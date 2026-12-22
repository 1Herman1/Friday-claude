import { matchRoutes } from 'react-router-dom'

const declaredRoutes = [
  { path: '/admin/*' },
  { path: '/' },
  { path: '/catalog' },
  { path: '/catalog/:slug' },
  { path: '/product/:slug' },
  { path: '/auth' },
  { path: '/pro/register' },
  { path: '/checkout' },
  { path: '/orders' },
  { path: '/orders/:number' },
  { path: '/bonus' },
  { path: '/club/rules' },
  { path: '/track' },
  { path: '/brands' },
  { path: '/about' },
  { path: '/contacts' },
  { path: '/offer' },
  { path: '/privacy' },
  { path: '/pro' },
  { path: '/staff-login' },
  { path: '/consultation' },
  { path: '/blog' },
  { path: '/blog/:slug' },
  { path: '/news' },
  { path: '/news/:slug' },
]

export function isShopNotFound(pathname: string): boolean {
  return matchRoutes(declaredRoutes, pathname) === null
}
