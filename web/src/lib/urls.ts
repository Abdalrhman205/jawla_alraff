let product = (path: string) => '/' + path
let photo = (id: string) => `/api/photos/${id}`

export const productUrl = (path: string) => product(path)
export const photoUrl = (id: string) => photo(id)
/** The demo carries its pictures inside the page instead of asking a server. */
export const setUrls = (p: typeof product, q: typeof photo) => { product = p; photo = q }
