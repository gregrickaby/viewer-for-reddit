import styles from './submit-screen.module.css'

/**
 * For the page's static shell, since what streams in stays hidden without script. The style shows
 * it only then, and unlike `<noscript>` its text can be found as any other.
 */
export function FilesNote() {
  return <p className={styles.note}>Posting images or video needs JavaScript.</p>
}
