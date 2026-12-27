import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageMeta } from '../hooks/usePageMeta'
import { fetchListingDirectory } from '../lib/listings'
import { DIRECTORY_PATH, DIRECTORY_TITLE, DIRECTORY_DESCRIPTION, listingDirectoryGroups } from '../lib/listingDirectory'
import '../components/home/HomePage.css'
import './ListingDirectoryPage.css'

export default function ListingDirectoryPage() {
  usePageMeta({ title: DIRECTORY_TITLE, description: DIRECTORY_DESCRIPTION, canonicalPath: DIRECTORY_PATH })
  const [groups, setGroups] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetchListingDirectory(controller.signal).then(rows => {
      if (!controller.signal.aborted) setGroups(listingDirectoryGroups(rows))
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [])

  return (
    <article className="listing-directory">
      <Link className="listing-directory__back" to="/browse">
        <span aria-hidden="true">←</span> Back to Browse
      </Link>
      <h1>{DIRECTORY_TITLE}</h1>
      <p>{DIRECTORY_DESCRIPTION}</p>
      {failed ? <p role="alert">Unable to load listings. Please try again.</p>
        : !groups ? <p role="status">Loading listings…</p>
          : !groups.length && <p>No listings available right now.</p>}
      <nav aria-label="Jump to category">
        {groups?.map(({ name }, i) => <a className="home-discovery-chip" key={name} href={'#category-' + i}>{name}</a>)}
      </nav>
      {groups?.map(({ name, items }, i) => (
        <section key={name} id={'category-' + i}>
          <h2>{name} <span>({items.length})</span></h2>
          <ul>
            {items.map(({ path, title, price }) => (
              <li key={path}><Link to={path}><span>{title}</span> <strong>{price}</strong></Link></li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  )
}
