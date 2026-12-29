import type { Answer } from '@/data/fitness/country_page';

/** The same questions and answers the page shows, for search engines and assistants. */
export const answersData = (answers: Answer[], url: string) => ({
  '@type': 'FAQPage',
  '@id': `${url}#answers`,
  inLanguage: 'en',
  mainEntity: answers.map((a) => ({ '@type': 'Question', name: a.question, acceptedAnswer: { '@type': 'Answer', text: a.answer } })),
});

export function Answers({ title, answers }: { title: string; answers: Answer[] }) {
  return (
    <section aria-labelledby="answers" className="mt-8">
      <h2 id="answers" className="font-display text-xl font-bold tracking-tight text-brand-primary">{title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {answers.map((a) => (
          <div key={a.question} className="rounded-card border bg-card p-5">
            <h3 className="font-semibold">{a.question}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{a.answer}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
