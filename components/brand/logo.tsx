import Image from 'next/image'

import styles from './logo.module.css'
import icon from './snoo.svg'

/** Brand mark: the app icon, decorative. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className={styles.root}>
      <Image alt="" className={styles.mark} height={size} src={icon} width={size} />
    </span>
  )
}
