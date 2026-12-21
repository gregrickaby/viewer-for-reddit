import type { ReactNode } from 'react'

import { Icon } from '@/components/design/icon'

import styles from './question-list.module.css'

export interface Question {
  question: string
  answer: ReactNode
}

/**
 * Questions in folded boxes, with the first one open. Each is a native `details`, so it opens
 * without JavaScript and find-in-page reaches the answers.
 *
 * @summary folded question boxes with the first one open
 */
export function QuestionList({ items }: { items: readonly Question[] }) {
  return (
    <div className={styles.list}>
      {items.map((item, index) => (
        <details className={styles.box} key={item.question} open={index === 0}>
          <summary className={styles.summary}>
            {item.question}
            <span className={styles.chevron}>
              <Icon name="chevron-down" size={20} />
            </span>
          </summary>
          <p className={styles.answer}>{item.answer}</p>
        </details>
      ))}
    </div>
  )
}
