import Link from 'next/link'

import { Avatar } from '@/components/design/people/avatar'
import { Icon } from '@/components/design/ui/icon'
import { MenuItem, MenuList } from '@/components/design/ui/menu'
import { MenuPanel, MenuPanelText } from '@/components/design/ui/menu-panel'
import { communityName, communityParts, isProfileCommunity } from '@/lib/format'

import styles from './community-picker.module.css'

interface PickerCommunity {
  /** The name without `r/`. */
  name: string
  /** The community's picture. */
  icon: string | null
  /** Blurs the picture, for an NSFW community under the reader's blur setting. */
  blurred?: boolean
}

interface CommunityPickerProps {
  /** The panel's id, unique on the page. */
  id: string
  /** The community being posted to. Without one the button reads "Select Community". */
  selected?: PickerCommunity
  /** The communities to offer, each a link to its create-post page. */
  communities: PickerCommunity[]
}

function Picture({ blurred, icon, name }: PickerCommunity) {
  return icon || isProfileCommunity(name) ? (
    <Avatar blurred={blurred} size={24} src={icon} />
  ) : (
    <Icon name="community-fill" size={24} />
  )
}

/**
 * reddit.com's community button on its create-post page: a bordered pill that opens the reader's
 * communities. Each is a link to that community's form, so picking works before the app's scripts load.
 *
 * @summary the button that picks where a post goes
 */
export function CommunityPicker({ communities, id, selected }: CommunityPickerProps) {
  return (
    <div>
      <button className={styles.trigger} popoverTarget={id} type="button">
        {selected ? <Picture {...selected} /> : null}
        {selected ? communityName(selected.name) : 'Select Community'}
        <Icon name="chevron-down" size={16} />
      </button>
      <MenuPanel fromStart id={id} placement="anchored" title="Select Community">
        {communities.length === 0 ? (
          <MenuPanelText>
            No communities to show.{' '}
            <Link className={styles.search} href="/search">
              Search communities
            </Link>
          </MenuPanelText>
        ) : (
          <MenuList thinScrollbar>
            {communities.map((community) => (
              <MenuItem
                href={`/r/${community.name}/submit`}
                key={community.name}
                media={<Picture {...community} />}
                on={community.name === selected?.name}
              >
                {communityParts(community.name)}
              </MenuItem>
            ))}
          </MenuList>
        )}
      </MenuPanel>
    </div>
  )
}
