'use client'

import type { ResellerLocale } from '@misebako/sdk/schemas'
import { AppearanceMenu as SharedAppearanceMenu } from '@misebako/ui/appearance-menu'
import { norenMessages } from '@/i18n'

export function AppearanceMenu({ locale }: { locale: ResellerLocale }) {
  return <SharedAppearanceMenu labels={norenMessages[locale].appearance} />
}
