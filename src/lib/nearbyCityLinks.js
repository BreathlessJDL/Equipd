import { LOCATION_PAGES } from './locations.js'
import { safeDistanceMiles } from './listingDistance.js'

export function nearestCityLinks(latitude, longitude) {
  return Object.values(LOCATION_PAGES)
    .map(({ name, slug, centre }) => ({
      label: name,
      to: '/listings/' + slug,
      miles: safeDistanceMiles(latitude, longitude, centre.latitude, centre.longitude),
    }))
    .filter(city => city.miles != null)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, 3)
}
