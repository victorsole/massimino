// What each viewer may see of a team. Emails are for whoever manages it.

export const publicPerson = (person: any) => {
  if (!person) return person;
  const { email: _email, ...rest } = person;
  return rest;
};

/** Members see each other, but only whoever manages the team sees email addresses. */
export function withoutEmails(team: any, canManage: boolean) {
  if (canManage) return team;
  return {
    ...team,
    trainer: publicPerson(team.trainer),
    members: team.members?.map((m: any) => ({ ...m, user: publicPerson(m.user) })),
  };
}

/** What anyone can see of a public team: how many members, not who they are. */
export function publicTeam(team: any) {
  const { members: _members, ...rest } = team;
  return { ...rest, trainer: publicPerson(team.trainer) };
}
