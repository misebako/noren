import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveCheckoutReturnUrl } from '../src/server/checkout-return-url.ts'

const domain = 'reseller.example'
const base = `https://${domain}/complete`
const marker = '123e4567-e89b-42d3-a456-426614174000'
const query = 'ref={orderId}&label=one%20two&tag=%7e&tag=a+b&bad%=x'
const hash = '#receipt?cartCheckoutId=fragment'

test('checkout preserves custom query ordering, encoding, the raw order placeholder and fragment', () => {
  const target = `${base}?${query}${hash}`
  assert.equal(resolveCheckoutReturnUrl(domain, target), target)
  assert.equal(resolveCheckoutReturnUrl(domain, target, marker), `${base}?${query}&cartCheckoutId=${marker}${hash}`)
  assert.equal(resolveCheckoutReturnUrl(domain, `${base}#done`, marker), `${base}?cartCheckoutId=${marker}#done`)
})

test('checkout discards untrusted duplicate and encoded cart markers without rewriting other query fields', () => {
  const target = `${base}?cartCheckoutId=stale&${query}&%63artCheckoutId=forged&cartCheckoutId${hash}`
  assert.equal(resolveCheckoutReturnUrl(domain, target), `${base}?${query}${hash}`)
  assert.equal(resolveCheckoutReturnUrl(domain, target, marker), `${base}?${query}&cartCheckoutId=${marker}${hash}`)
  assert.equal(resolveCheckoutReturnUrl(domain, `${base}?cartCheckoutId=stale#done`), `${base}#done`)
})

test('checkout never accepts a foreign or insecure return destination', () => {
  for (const target of ['https://foreign.example/done', `http://${domain}/done`, 'invalid']) {
    assert.equal(resolveCheckoutReturnUrl(domain, target, marker), `https://${domain}/orders?cartCheckoutId=${marker}`)
  }
  assert.equal(resolveCheckoutReturnUrl('shop.test', 'http://shop.test/paid'), 'http://shop.test/paid')
})
