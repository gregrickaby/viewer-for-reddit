import type { ReactNode } from 'react'

import { QuestionList } from '@/components/design/ui/question-list'
import { SignInForm } from '@/components/site/landing-sign-in'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'

/** A signed-out page about one thing the site does: sign-in above and below, questions last. */
export function TopicScreen({
  children,
  closingLead,
  closingNote,
  closingTitle,
  eyebrow,
  lead,
  note,
  questions,
  title,
}: {
  /** The sections between the opening and the questions. */
  children: ReactNode
  closingLead: string
  closingNote: ReactNode
  closingTitle: string
  eyebrow: string
  lead: string
  note: string
  questions: Parameters<typeof QuestionList>[0]['items']
  title: string
}) {
  return (
    <SiteShell>
      <div className={site.content}>
        <section aria-labelledby="topic-title" className={site.intro}>
          <p className={site.eyebrow}>{eyebrow}</p>
          <h1 id="topic-title">{title}</h1>
          <p className={site.lead}>{lead}</p>
          <SignInForm />
          <p className={site.note}>{note}</p>
        </section>

        {children}

        <section aria-labelledby="faq-title" className={site.section}>
          <h2 id="faq-title">Questions</h2>
          <QuestionList items={questions} />
        </section>

        <section aria-labelledby="closing-title" className={site.closing}>
          <h2 id="closing-title">{closingTitle}</h2>
          <p className={site.lead}>{closingLead}</p>
          <SignInForm />
          <p className={site.note}>{closingNote}</p>
        </section>
      </div>
    </SiteShell>
  )
}
