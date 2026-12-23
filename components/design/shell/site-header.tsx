import type { ReactNode } from 'react'

import styles from './site-header.module.css'

interface SiteHeaderProps {
  /** A link home holding the site's name, as `Wordmark` draws it. The header styles the link. */
  brand: ReactNode
  /** The search box. */
  search: ReactNode
  /**
   * On phones, shown in the bar in place of the search row. Pages other than Home pass it. From
   * 768px it is hidden.
   */
  searchLink?: ReactNode
  /** The button that opens the sidebar. It shows from 768px to 1199px. */
  menu?: ReactNode
  /** The link to a new post, before the gear. Signed-in pages pass it. */
  create?: ReactNode
  /** The gear button, with its panel. */
  settings: ReactNode
  /** The avatar button, with its panel. */
  account: ReactNode
}

/**
 * The bar at the top of every page: the sidebar button, the site's name, the search box, the
 * settings gear and the account button. It is plain markup with no script, and each part is a
 * slot, because the page owns what they do.
 *
 * Under 768px it scrolls away with the page: the bar holds the name and the buttons, and the
 * search box has its own row under it, or a link to search stands in the bar when a page passes
 * `searchLink`. From 768px it sticks to the top. The name is hidden from 768 to 959px and shows
 * from 960px. The sidebar button needs the `menu` slot and shows from 768px to 1199px. From
 * 1200px the search box is a fixed 560px wide, centered from 1416px.
 *
 * The tab order follows the page: menu, name, search, create, settings, account. On a phone the search
 * row sits last in the grid, so it is under the bar while earlier in the markup.
 *
 * @summary the site header with the name, search, settings and account
 */
export function SiteHeader({
  account,
  brand,
  create,
  menu,
  search,
  searchLink,
  settings,
}: SiteHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.start}>
        {menu ? <div className={styles.menu}>{menu}</div> : null}
        <div className={styles.brand}>{brand}</div>
      </div>
      {searchLink ? <div className={styles.link}>{searchLink}</div> : null}
      <div className={`${styles.search} ${searchLink ? styles.searchHidden : ''}`}>{search}</div>
      <div className={styles.end}>
        {create}
        {settings}
        {account}
      </div>
    </header>
  )
}
