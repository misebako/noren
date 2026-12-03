'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Container,
  EmptyState,
  Flex,
  Group,
  Menu,
  Paper,
  Stack,
  Text,
  ThemeIcon,
} from '@mantine/core'
import { useMounted } from '@mantine/hooks'
import { formatPrice } from '@misebako/sdk/money'
import { mailtoHref, type ResellerLocale, type ResellerPublicInfo } from '@misebako/sdk/schemas'
import { AlertTriangle, CircleUserRound, ClipboardList, LogIn, LogOut, RefreshCw, Settings } from 'lucide-react'
import { AccountAvatar } from '@misebako/ui/account-avatar'
import {
  navCurrent,
  SkipLink,
  StoreFooter,
  StoreHeader,
  StoreNotice,
  type StoreFooterGroup,
} from '@misebako/ui/store-chrome'
import { CartLink } from '@/components/checkout/cart-provider'
import { useBuyer } from '@/components/orders/buyer-provider'
import { norenMessages } from '@/i18n'
import { activeSocialLinks } from '@/shared/catalog'
import { AppearanceMenu } from './appearance-menu'
import { RegionMenu } from './display-currency'

export type ResellerStoreHeaderInfo = Pick<
  ResellerPublicInfo,
  'name' | 'notice' | 'domain' | 'supportEmail' | 'socialLinks'
>

interface NorenAppShellProps {
  locale: ResellerLocale
  store?: ResellerStoreHeaderInfo | null
  children: ReactNode
}

export function NorenAppShell({ locale, store, children }: NorenAppShellProps) {
  const pathname = usePathname()
  const mounted = useMounted()
  const { session, signOut } = useBuyer()
  const nav = norenMessages[locale].nav
  const footer = norenMessages[locale].footer
  const ordT = norenMessages[locale].orders
  const storeName = store?.name ?? nav.defaultStoreName

  const accountDisplayLabel = session?.profile?.label ?? session?.email.split('@')[0] ?? ''
  const accountAvatar = session ? (
    session.profile ? (
      <AccountAvatar profile={session.profile} size={28} />
    ) : (
      <Avatar size={28} radius="xl" color="blue" aria-hidden="true">
        {session.email[0]?.toUpperCase() ?? 'U'}
      </Avatar>
    )
  ) : (
    <CircleUserRound size={20} aria-hidden="true" />
  )

  const accountControl = !mounted ? (
    <ActionIcon
      component={Link}
      href={session ? '/orders' : '/account'}
      size="input-sm"
      variant="subtle"
      color="gray"
      aria-label={nav.account}
    >
      {accountAvatar}
    </ActionIcon>
  ) : (
    <Menu position="bottom-end" width={264} shadow="md" radius="md" returnFocus>
      <Menu.Target>
        <ActionIcon size="input-sm" variant="subtle" color="gray" aria-label={nav.account}>
          {accountAvatar}
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {!session ? (
          <>
            <Menu.Item component={Link} href="/account" leftSection={<LogIn size={16} aria-hidden />}>
              {nav.signIn}
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item component={Link} href="/orders" leftSection={<ClipboardList size={16} aria-hidden />}>
              {nav.orders}
            </Menu.Item>
          </>
        ) : (
          <>
            <Menu.Label>
              <Group gap="sm" wrap="nowrap" py={4}>
                {session.profile ? (
                  <AccountAvatar profile={session.profile} size={38} />
                ) : (
                  <Avatar size={38} radius="xl" color="blue" aria-hidden="true">
                    {session.email[0]?.toUpperCase() ?? 'U'}
                  </Avatar>
                )}
                <Stack gap={0} miw={0}>
                  <Text size="sm" fw={600} c="var(--mantine-color-text)" truncate title={accountDisplayLabel}>
                    {accountDisplayLabel}
                  </Text>
                  <Text size="xs" c="dimmed" fw={400} truncate title={session.email}>
                    {session.email}
                  </Text>
                  {session.walletAvailableMinor !== null && (
                    <Text size="xs" c="dimmed" fw={400}>
                      {ordT.walletBalanceLabel}:{' '}
                      {formatPrice(BigInt(session.walletAvailableMinor), session.currency, locale)}
                    </Text>
                  )}
                </Stack>
              </Group>
            </Menu.Label>
            <Menu.Divider />
            <Menu.Item component={Link} href="/orders" leftSection={<ClipboardList size={16} aria-hidden />}>
              {nav.orders}
            </Menu.Item>
            <Menu.Item component={Link} href="/account" leftSection={<Settings size={16} aria-hidden />}>
              {nav.accountSettings}
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item
              onClick={() => void signOut({ scope: 'current' })}
              leftSection={<LogOut size={16} aria-hidden />}
            >
              {ordT.signOut}
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  )

  const links = [
    { href: '/', label: nav.home },
    { href: '/products', label: nav.products },
    { href: '/help', label: nav.help },
    { href: '/about', label: nav.about },
  ].map(link => ({ ...link, current: navCurrent(pathname, link.href) }))

  const activeSocials = activeSocialLinks(store?.socialLinks)
  const footerGroups: StoreFooterGroup[] = [
    {
      title: footer.shop,
      links: [
        { href: '/products', label: nav.products },
        { href: '/cart', label: nav.cart },
        { href: '/orders', label: nav.orders },
      ],
    },
    {
      title: footer.resources,
      links: [
        { href: '/help', label: footer.helpCenter },
        ...activeSocials.map(social => ({ href: social.href, label: social.label, external: true })),
      ],
    },
    {
      title: nav.about,
      links: [
        { href: '/about', label: footer.aboutUs },
        { href: '/privacy', label: footer.privacy },
      ],
    },
  ]

  return (
    <Flex direction="column" mih="100dvh">
      <SkipLink href="#main-content">{nav.skip}</SkipLink>

      {store?.notice && pathname !== '/account' && !pathname.startsWith('/orders') && (
        <StoreNotice label={norenMessages[locale].storefront.announcementLabel}>{store.notice}</StoreNotice>
      )}

      <StoreHeader
        LinkComponent={Link}
        title={storeName}
        navLabel={nav.navLabel}
        links={links}
        tools={
          <>
            <Group gap="xs" wrap="nowrap">
              <AppearanceMenu locale={locale} />
              <RegionMenu />
            </Group>
            <Group gap="xs" wrap="nowrap">
              <CartLink locale={locale} active={pathname === '/cart'} />
              {accountControl}
            </Group>
          </>
        }
      />

      <Box component="main" id="main-content" tabIndex={-1} flex={1}>
        <Container size="lg" py="xl">
          {children}
        </Container>
      </Box>

      <StoreFooter
        LinkComponent={Link}
        title={storeName}
        description={footer.description}
        supportEmail={store?.supportEmail ? { href: mailtoHref(store.supportEmail), label: store.supportEmail } : null}
        groups={footerGroups}
      />
    </Flex>
  )
}

export function UnavailableView({
  locale,
  reason,
}: {
  locale: ResellerLocale
  reason: 'suspended' | 'disabled' | 'unconfigured' | 'error'
}) {
  const t = norenMessages[locale].unavailable
  const title =
    reason === 'suspended'
      ? t.suspendedTitle
      : reason === 'disabled'
        ? t.disabledTitle
        : reason === 'unconfigured'
          ? t.unconfiguredTitle
          : t.errorTitle
  const body =
    reason === 'suspended'
      ? t.suspendedBody
      : reason === 'disabled'
        ? t.disabledBody
        : reason === 'unconfigured'
          ? t.unconfiguredBody
          : t.errorBody

  return (
    <Paper withBorder radius="md" p="xl" maw={560} mx="auto" mt="xl">
      <EmptyState
        icon={(
          <ThemeIcon
            size={48}
            radius="xl"
            variant="light"
            color={reason === 'unconfigured' ? 'gray' : reason === 'suspended' ? 'orange' : 'red'}
          >
            <AlertTriangle size={24} aria-hidden />
          </ThemeIcon>
        )}
      >
        <EmptyState.Title order={1}>{title}</EmptyState.Title>
        <EmptyState.Description>{body}</EmptyState.Description>
        <EmptyState.Actions>
          {reason === 'suspended' ? (
            <Button component={Link} href="/orders" variant="light">
              {norenMessages[locale].account.openOrders}
            </Button>
          ) : (
            <Button
              variant="light"
              size="xs"
              leftSection={<RefreshCw size={14} aria-hidden />}
              onClick={() => window.location.reload()}
            >
              {t.retry}
            </Button>
          )}
        </EmptyState.Actions>
      </EmptyState>
    </Paper>
  )
}
