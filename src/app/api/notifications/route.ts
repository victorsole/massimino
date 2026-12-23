/**
 * The bell: your notifications, your conversations, and marking them as read.
 * Devices are in register-device, the training reminder in reminder.
 */

import { blockedIds } from '@/services/safety/blocks';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { prisma } from '@/core/database';
import { z } from 'zod';

// Validation schemas
const markReadSchema = z.object({
  action: z.literal('mark_read'),
  notificationId: z.string().min(1, 'Notification ID is required'),
});

// ============================================================================
// GET - conversations or notification history
// ============================================================================

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'history';

    switch (type) {
      case 'conversations': {
        // Get user's chat conversations
        const limit = parseInt(searchParams.get('limit') || '20');

        const chatRooms = await prisma.chat_rooms.findMany({
          where: {
            chat_room_participants: {
              some: {
                userId: session.user.id,
                isActive: true,
              },
            },
            isActive: true,
            // A room is created when someone opens a chat; list it once something was said
            chat_messages: { some: { deletedAt: null } },
          },
          include: {
            chat_room_participants: {
              where: { isActive: true },
              include: {
                users: {
                  select: {
                    id: true,
                    name: true,
                    image: true,
                  },
                },
              },
            },
            chat_messages: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: {
                users: { // sender
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
          orderBy: { updatedAt: 'desc' },
          take: limit,
        });

        // Calculate unread counts and format response
        // Conversations with someone blocked, in either direction, are put away until the block ends
        const blocked = await blockedIds(session.user.id);
        const visibleRooms = chatRooms.filter(
          (room) => room.type !== 'DIRECT' || !room.chat_room_participants.some((p) => blocked.has(p.userId))
        );
        const conversations = await Promise.all(
          visibleRooms.map(async (room) => {
            // Each message creates a notification that is marked read when the room is opened
            const unreadCount = await prisma.push_notifications.count({
              where: {
                userId: session.user.id,
                type: 'MESSAGE',
                readAt: null,
                data: { path: ['roomId'], equals: room.id },
              },
            });

            return {
              id: room.id,
              name: room.name,
              type: room.type,
              lastMessage: room.chat_messages[0] ? {
                id: room.chat_messages[0].id,
                content: room.chat_messages[0].content,
                createdAt: room.chat_messages[0].createdAt.toISOString(),
                senderId: room.chat_messages[0].senderId,
                senderName: room.chat_messages[0].users.name,
              } : undefined,
              participants: room.chat_room_participants.map(p => ({
                userId: p.users.id,
                userName: p.users.name,
                userImage: p.users.image,
              })),
              unreadCount,
              updatedAt: room.updatedAt.toISOString(),
            };
          })
        );

        return NextResponse.json({
          success: true,
          conversations,
        });
      }

      case 'history': {
        // Get user's notification history
        const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1);
        const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20') || 20));
        // A reminder that waits for its hour is not a notification yet
        const visible = { userId: session.user.id, NOT: { status: 'PENDING' as const, scheduledAt: { not: null } } };
        const skip = (page - 1) * limit;

        const [unreadCount, notifications, total] = await Promise.all([
          prisma.push_notifications.count({ where: { ...visible, readAt: null } }),
          prisma.push_notifications.findMany({
            where: visible,
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
            select: {
              id: true,
              title: true,
              body: true,
              type: true,
              status: true,
              createdAt: true,
              scheduledAt: true,
              readAt: true,
              data: true,
            },
          }),
          prisma.push_notifications.count({ where: visible }),
        ]);

        return NextResponse.json({
          success: true,
          notifications,
          unreadCount,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        });
      }

      default:
        return NextResponse.json(
          { error: 'Invalid type parameter. Use "conversations" or "history"' },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('Get notifications error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch notification data' },
      { status: 500 }
    );
  }
}

// ============================================================================
// POST - mark as read
// ============================================================================

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const action = body.action;

    switch (action) {
      case 'mark_all_read': {
        await prisma.push_notifications.updateMany({
          where: { userId: session.user.id, readAt: null, NOT: { status: 'PENDING', scheduledAt: { not: null } } },
          data: { readAt: new Date() },
        });
        return NextResponse.json({ success: true });
      }

      case 'mark_read': {
        const { notificationId } = markReadSchema.parse(body);

        const notification = await prisma.push_notifications.findFirst({
          where: {
            id: notificationId,
            userId: session.user.id,
          },
        });

        if (!notification) {
          return NextResponse.json(
            { error: 'Notification not found' },
            { status: 404 }
          );
        }

        if (notification.readAt) {
          return NextResponse.json({
            success: true,
            message: 'Notification already marked as read',
          });
        }

        await prisma.push_notifications.update({
          where: { id: notificationId },
          data: { readAt: new Date() },
        });

        return NextResponse.json({
          success: true,
          message: 'Notification marked as read',
        });
      }

      default:
        return NextResponse.json(
          { error: 'Invalid action. Use "mark_read" or "mark_all_read"' },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('Notification action error:', error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.issues },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to process notification request' },
      { status: 500 }
    );
  }
}
