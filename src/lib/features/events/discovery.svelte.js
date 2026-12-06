export function createDiscoveryFilters() {
  const filters = $state({
    filter: 'All',
    eventSearch: '',
    eventFilterOpen: false,
    eventSortMode: 'recommended',
    eventTimeFilter: 'all',
    eventAvailabilityFilter: 'all',
    eventSkillFilter: 'all',
    homeSportsOpen: false,
    homeEsportsOpen: false
  });
  return filters;
}
