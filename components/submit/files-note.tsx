import styles from './submit-screen.module.css'

/**
 * For the page's static shell, since the form streams in and stays hidden without script:
 * `data-needs-script` keeps `app/styles/base.css` from showing it. The style shows the note
 * only then, and unlike `<noscript>` its text can be found as any other.
 */
export function FilesNote() {
  return (
    <p className={styles.note} data-needs-script="">
      Posting needs JavaScript.
    </p>
  )
}
