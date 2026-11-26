'use client'

import type { ResellerLocale } from '@misebako/sdk/schemas'
import { AppearanceMenu as SharedAppearanceMenu } from '@misebako/ui/appearance-menu'
import { norenMessages } from '@/i18n'
import { SCHEME_COOKIE_NAME } from '@/shared/cookie-names'

export function AppearanceMenu({ locale }: { locale: ResellerLocale }) {
  return <SharedAppearanceMenu cookieName={SCHEME_COOKIE_NAME} labels={norenMessages[locale].appearance} />
}
