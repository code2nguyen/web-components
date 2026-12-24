import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { C2Registry } from '@/components/c2n/C2Registry'
import '@fontsource-variable/inter/index.css'
import './globals.css'

export const metadata: Metadata = { title: { default: 'Orders', template: '%s · Orders' }, description: 'The c2n reference application.' }

// Before the first paint: what c2-theme-select stored, else the system's preference.
const themeScript = `(function(){var m;try{m=localStorage.getItem('orders-theme')}catch(e){}var d=m==='dark'||(m!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'})()`

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <C2Registry />
        {children}
      </body>
    </html>
  )
}
