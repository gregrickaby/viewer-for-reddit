import type { ReactNode } from 'react'

import styles from './question-list.module.css'

interface Question {
  question: string
  answer: ReactNode
}

/**
 * Questions in folding rows between hairlines, with the first one open. Each is a native `details`, so it opens
 * without JavaScript and find-in-page reaches the answers.
 *
 * @summary folding questions with the first one open
 */
export function QuestionList({
  items,
}: {
  /** The questions and answers, in order. */
  items: readonly Question[]
}) {
  return (
    <div className={styles.list}>
      {items.map((item, index) => (
        <details className={styles.box} key={item.question} open={index === 0}>
          <summary className={styles.summary}>{item.question}</summary>
          <div className={styles.answer}>{item.answer}</div>
        </details>
      ))}
    </div>
  )
}
