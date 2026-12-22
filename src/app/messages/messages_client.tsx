'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ArrowLeft, Loader2, MessageCircle, Plus, Search, Send, User, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { notify } from '@/lib/notify';
import { ReportOrBlock } from '@/components/safety/report_or_block';

interface Participant {
  userId: string;
  userName: string | null;
  userImage: string | null;
}

interface Conversation {
  id: string;
  name: string | null;
  type: string;
  lastMessage?: { content: string; createdAt: string; senderId: string };
  participants: Participant[];
  unreadCount: number;
  updatedAt: string;
}

interface ChatMessage {
  id: string;
  content: string;
  senderId: string;
  createdAt: string;
  users: { id: string; name: string | null; image: string | null };
}

const MAX_LENGTH = 1000;
const POLL_MS = 5000;

function formatTime(iso: string): string {
  const date = new Date(iso);
  const isToday = date.toDateString() === new Date().toDateString();
  return isToday
    ? date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function ConversationAvatar({ image, group }: { image?: string | null; group: boolean }) {
  if (image) {
    // Avatars come from many hosts (Google, uploads), so next/image is not an option here
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" className="w-10 h-10 rounded-full object-cover flex-shrink-0" />;
  }
  const Icon = group ? Users : User;
  return (
    <span className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0">
      <Icon className="h-5 w-5 text-gray-600" aria-hidden="true" />
    </span>
  );
}

export function MessagesClient() {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const myId = session?.user?.id;
  const requestedUserId = searchParams.get('userId');
  const requestedRoomId = searchParams.get('room');
  const prefill = searchParams.get('prefill');

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const other = (c: Conversation) => c.participants.find((p) => p.userId !== myId);
  const nameOf = (c: Conversation) =>
    c.name || (c.type === 'GROUP' ? 'Group chat' : other(c)?.userName || 'Massimino member');

  const loadConversations = useCallback(async (): Promise<Conversation[]> => {
    const res = await fetch('/api/notifications?type=conversations&limit=50', { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not load your conversations');
    const list: Conversation[] = (await res.json()).conversations ?? [];
    setConversations(list);
    return list;
  }, []);

  // First load: open the conversation the link asks for (?room= or ?userId=)
  useEffect(() => {
    if (!myId) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await loadConversations();
        if (cancelled) return;
        if (requestedUserId) {
          const res = await fetch('/api/coaching/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ otherUserId: requestedUserId }),
          });
          const data = await res.json();
          if (cancelled) return;
          if (!res.ok) {
            setError(data.error || 'Could not open this conversation');
            return;
          }
          setSelected(
            list.find((c) => c.id === data.roomId) ?? {
              id: data.roomId,
              name: null,
              type: 'DIRECT',
              participants: [
                { userId: data.otherUser.id, userName: data.otherUser.name, userImage: data.otherUser.image },
              ],
              unreadCount: 0,
              updatedAt: new Date().toISOString(),
            }
          );
          if (prefill) setDraft(prefill.slice(0, MAX_LENGTH));
        } else if (requestedRoomId) {
          setSelected(list.find((c) => c.id === requestedRoomId) ?? null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Something went wrong');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [myId, requestedUserId, requestedRoomId, prefill, loadConversations]);

  // Messages of the open conversation, refreshed while it is open
  const roomId = selected?.id;
  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;
    const load = async () => {
      const res = await fetch(`/api/coaching/messages/${roomId}`, { cache: 'no-store' }).catch(() => null);
      if (cancelled || !res?.ok) return;
      const next: ChatMessage[] = (await res.json()).messages ?? [];
      if (cancelled) return;
      // Keep the same array when nothing changed, so the view does not jump
      setMessages((prev) => (prev.length === next.length && prev.at(-1)?.id === next.at(-1)?.id ? prev : next));
      setConversations((prev) => prev.map((c) => (c.id === roomId ? { ...c, unreadCount: 0 } : c)));
    };
    setMessages([]);
    setLoadingRoom(true);
    load().finally(() => { if (!cancelled) setLoadingRoom(false); });
    const timer = setInterval(load, POLL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [roomId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages]);

  const open = (conversation: Conversation) => {
    setError(null);
    setDraft('');
    setSelected(conversation);
    router.replace(`/messages?room=${conversation.id}`, { scroll: false });
  };

  const close = () => {
    setSelected(null);
    router.replace('/messages', { scroll: false });
  };

  const send = async () => {
    const content = draft.trim();
    if (!roomId || !content || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/coaching/messages/${roomId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Your message was not sent. Please try again.');
        return;
      }
      setMessages((prev) => (prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]));
      setDraft('');
      await loadConversations().catch(() => undefined);
    } catch {
      notify('Your message was not sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const visible = conversations.filter((c) => nameOf(c).toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-brand-primary mb-2">Messages</h1>
        <p className="text-brand-primary-light">Your conversations with coaches and athletes</p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:h-[600px]">
        <Card className={`h-full min-h-[320px] flex-col overflow-hidden ${selected ? 'hidden lg:flex' : 'flex'}`}>
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Conversations</CardTitle>
              <Button size="sm" variant="outline" asChild>
                <Link href="/massiminos" aria-label="Find someone to message">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" aria-hidden="true" />
              <Input
                aria-label="Search conversations"
                placeholder="Search conversations..."
                className="pl-10"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent className="p-0 flex-1 overflow-y-auto">
            {loading ? (
              <Loader2 className="h-6 w-6 mx-auto my-8 animate-spin text-brand-primary" aria-label="Loading" />
            ) : visible.length === 0 ? (
              <div className="p-6 text-center text-sm text-gray-600">
                <MessageCircle className="h-10 w-10 mx-auto mb-3 text-gray-300" aria-hidden="true" />
                {query ? (
                  <p>No conversation matches your search.</p>
                ) : (
                  <p>
                    No conversations yet. Open a profile in{' '}
                    <Link href="/massiminos" className="font-medium text-brand-primary underline">Discover</Link>{' '}
                    and choose Message.
                  </p>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {visible.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => open(c)}
                      aria-current={selected?.id === c.id}
                      className={`w-full p-4 flex items-start gap-3 text-left hover:bg-gray-50 ${
                        selected?.id === c.id ? 'bg-brand-primary/5' : ''
                      }`}
                    >
                      <ConversationAvatar image={other(c)?.userImage} group={c.type === 'GROUP'} />
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-gray-900 truncate">{nameOf(c)}</span>
                          <span className="text-xs text-gray-500 flex-shrink-0">
                            {formatTime(c.lastMessage?.createdAt ?? c.updatedAt)}
                          </span>
                        </span>
                        <span className="flex items-center justify-between gap-2 mt-1">
                          <span className="text-xs text-gray-500 truncate">
                            {c.lastMessage?.senderId === myId ? 'You: ' : ''}
                            {c.lastMessage?.content}
                          </span>
                          {c.unreadCount > 0 && <Badge>{c.unreadCount}</Badge>}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card
          className={`lg:col-span-2 h-[70vh] lg:h-full flex-col overflow-hidden ${selected ? 'flex' : 'hidden lg:flex'}`}
        >
          {selected ? (
            <>
              <CardHeader className="border-b flex-row items-center gap-3 space-y-0">
                <Button variant="ghost" size="sm" className="lg:hidden" onClick={close} aria-label="Back to conversations">
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <ConversationAvatar image={other(selected)?.userImage} group={selected.type === 'GROUP'} />
                <h2 className="min-w-0 flex-1 font-semibold text-brand-primary truncate">{nameOf(selected)}</h2>
                {selected.type === 'DIRECT' && other(selected) && (
                  <ReportOrBlock
                    userId={other(selected)!.userId}
                    name={nameOf(selected)}
                    roomId={selected.id}
                    onBlocked={() => {
                      setConversations((prev) => prev.filter((c) => c.id !== selected.id));
                      close();
                    }}
                  />
                )}
              </CardHeader>

              <CardContent className="flex-1 overflow-y-auto p-4 space-y-2" aria-live="polite">
                {loadingRoom && messages.length === 0 ? (
                  <Loader2 className="h-6 w-6 mx-auto my-8 animate-spin text-brand-primary" aria-label="Loading" />
                ) : messages.length === 0 ? (
                  <p className="text-center text-sm text-gray-600 py-8">No messages yet. Write the first one below.</p>
                ) : (
                  messages.map((m) => {
                    const mine = m.senderId === myId;
                    return (
                      <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[80%] lg:max-w-md px-4 py-2 rounded-2xl ${
                            mine ? 'bg-brand-primary text-white' : 'bg-gray-100 text-gray-900'
                          }`}
                        >
                          {!mine && selected.type === 'GROUP' && (
                            <p className="text-xs font-medium mb-1">{m.users.name}</p>
                          )}
                          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{m.content}</p>
                          <p className={`text-xs mt-1 ${mine ? 'text-white/80' : 'text-gray-600'}`}>
                            {formatTime(m.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </CardContent>

              <form
                className="p-4 border-t"
                onSubmit={(e) => { e.preventDefault(); void send(); }}
              >
                <div className="flex items-center gap-2">
                  <Input
                    aria-label="Message"
                    placeholder="Type a message..."
                    value={draft}
                    maxLength={MAX_LENGTH}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  <Button type="submit" disabled={!draft.trim() || sending} aria-label="Send message">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
                {draft.length > MAX_LENGTH * 0.8 && (
                  <p className="mt-1 text-xs text-gray-500">{draft.length}/{MAX_LENGTH}</p>
                )}
              </form>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center text-gray-600 p-6">
              <MessageCircle className="h-12 w-12 mb-3 text-gray-300" aria-hidden="true" />
              <p>Choose a conversation from the list to read it.</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
