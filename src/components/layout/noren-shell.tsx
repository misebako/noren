'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import {
  ActionIcon,
  Anchor,
  Avatar,
  Box,
  Button,
  Container,
  Divider,
  EmptyState,
  Flex,
  Grid,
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
import { AlertTriangle, CircleUserRound, KeyRound, LogIn, LogOut, ReceiptText, RefreshCw } from 'lucide-react'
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

  const accountAvatar = session ? (
    <Avatar size={28} radius="xl" color="blue" aria-hidden="true">
      {session.email[0]?.toUpperCase() ?? 'U'}
    </Avatar>
  ) : (
    <CircleUserRound size={20} aria-hidden="true" />
  )

  const accountControl = !mounted ? (
    <ActionIcon
      component={Link}
      href={session ? '/account' : '/orders'}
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
            <Menu.Item component={Link} href="/orders" leftSection={<LogIn size={16} aria-hidden />}>
              {nav.signIn}
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item component={Link} href="/account" leftSection={<KeyRound size={16} aria-hidden />}>
              {nav.account}
            </Menu.Item>
          </>
        ) : (
          <>
            <Menu.Label>
              <Group gap="sm" wrap="nowrap" py={4}>
                <Avatar size={38} radius="xl" color="blue" aria-hidden="true">
                  {session.email[0]?.toUpperCase() ?? 'U'}
                </Avatar>
                <Stack gap={0} miw={0}>
                  <Text size="sm" fw={600} c="var(--mantine-color-text)" truncate title={session.email}>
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
            <Menu.Item component={Link} href="/orders" leftSection={<ReceiptText size={16} aria-hidden />}>
              {nav.orders}
            </Menu.Item>
            <Menu.Item component={Link} href="/account" leftSection={<KeyRound size={16} aria-hidden />}>
              {nav.account}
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
  ]

  const activeSocials = activeSocialLinks(store?.socialLinks)
  const footerGroups: Array<{
    title: string
    links: Array<{ href: string; label: string; external?: boolean }>
  }> = [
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
      <Button component="a" href="#main-content" className="skip-link">
        {nav.skip}
      </Button>

      {store?.notice && pathname !== '/account' && !pathname.startsWith('/orders') && (
        <Paper
          component="aside"
          role="note"
          aria-label={norenMessages[locale].storefront.announcementLabel}
          radius={0}
          bg="var(--mantine-primary-color-light)"
        >
          <Container size="lg" py="xs">
            <Text size="sm" style={{ whiteSpace: 'pre-line' }}>
              {store.notice}
            </Text>
          </Container>
        </Paper>
      )}

      <header>
        <Container size="lg" py="xs">
          <Grid align="center" gap="xs">
            <Grid.Col span="auto" miw={0}>
              <Anchor
                component={Link}
                href="/"
                c="inherit"
                underline="never"
                fw={700}
                size="lg"
                w="fit-content"
                maw="100%"
                display="block"
                truncate
                title={storeName}
              >
                {storeName}
              </Anchor>
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 'content' }} order={{ base: 3, sm: 2 }}>
              <Group component="nav" aria-label={nav.navLabel} className="store-nav-links" gap={2}>
                {links.map(({ href, label }) => {
                  const current = pathname === href
                    ? 'page'
                    : (href === '/products' && pathname.startsWith('/products/'))
                      || (href === '/help' && pathname.startsWith('/help/'))
                      ? 'location'
                      : undefined
                  return (
                    <Button
                      key={href}
                      component={Link}
                      href={href}
                      variant={current ? 'light' : 'subtle'}
                      color="gray"
                      px={{ base: 6, sm: 'sm' }}
                      aria-current={current}
                    >
                      {label}
                    </Button>
                  )
                })}
              </Group>
            </Grid.Col>
            <Grid.Col span="content" order={{ base: 2, sm: 3 }}>
              <Group justify="end" gap="xs" wrap="nowrap">
                <Group gap={4} wrap="nowrap">
                  <AppearanceMenu locale={locale} />
                  <RegionMenu />
                </Group>
                <Group gap={4} wrap="nowrap">
                  <CartLink locale={locale} active={pathname === '/cart'} />
                  {accountControl}
                </Group>
              </Group>
            </Grid.Col>
          </Grid>
        </Container>
        <Divider />
      </header>

      <Box component="main" id="main-content" tabIndex={-1} flex={1}>
        <Container size="lg" py="xl">
          {children}
        </Container>
      </Box>

      <footer>
        <Divider />
        <Container size="lg" py="xl">
          <Grid gap="lg">
            <Grid.Col span={{ base: 12, sm: 4, md: 5 }}>
              <Stack align="start" gap={2}>
                <Text fw={700} size="lg">{storeName}</Text>
                {footer.description && <Text size="sm" c="dimmed">{footer.description}</Text>}
                {store?.supportEmail && (
                  <Anchor href={mailtoHref(store.supportEmail)} c="dimmed" size="sm" mt={4}>
                    {store.supportEmail}
                  </Anchor>
                )}
              </Stack>
            </Grid.Col>
            {footerGroups.map(({ title, links: colLinks }) => (
              <Grid.Col key={title} span={{ base: 6, xs: 4, sm: 'auto' }}>
                <Stack component="nav" aria-label={title} align="start" gap={6}>
                  <Text fw={600} size="sm" mb={2}>{title}</Text>
                  {colLinks.map(item => (
                    item.external ? (
                      <Anchor
                        key={item.href}
                        href={item.href}
                        target="_blank"
                        rel="external noreferrer"
                        c="dimmed"
                        size="sm"
                      >
                        {item.label}
                      </Anchor>
                    ) : (
                      <Anchor
                        key={item.href}
                        component={Link}
                        href={item.href}
                        c="dimmed"
                        size="sm"
                      >
                        {item.label}
                      </Anchor>
                    )
                  ))}
                </Stack>
              </Grid.Col>
            ))}
          </Grid>
        </Container>
      </footer>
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
