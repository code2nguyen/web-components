'use client'

import { useEffect } from 'react'

let registration: Promise<unknown> | undefined

/** Registers every c2 element of the app, once, in the browser: the server only writes their tags. */
export function registerC2Elements(): Promise<unknown> {
  registration ??= Promise.all([
    import('@c2n/components/app-shell'),
    import('@c2n/components/avatar'),
    import('@c2n/components/badge'),
    import('@c2n/components/banner'),
    import('@c2n/components/breadcrumb'),
    import('@c2n/components/button'),
    import('@c2n/components/button-group'),
    import('@c2n/components/card'),
    import('@c2n/components/chart/sparkline'),
    import('@c2n/components/confirm-dialog'),
    import('@c2n/components/countdown'),
    import('@c2n/components/date-input'),
    import('@c2n/components/description-list'),
    import('@c2n/components/form'),
    import('@c2n/components/form-field'),
    import('@c2n/components/header'),
    import('@c2n/components/icon-button'),
    import('@c2n/components/import-mapper'),
    import('@c2n/components/link-button'),
    import('@c2n/components/list'),
    import('@c2n/components/list-item'),
    import('@c2n/components/menu'),
    import('@c2n/components/modal'),
    import('@c2n/components/number-input'),
    import('@c2n/components/otp-input'),
    import('@c2n/components/page-header'),
    import('@c2n/components/password-field'),
    import('@c2n/components/password-field/new-password-field'),
    import('@c2n/components/relative-time'),
    import('@c2n/components/search-field'),
    import('@c2n/components/select'),
    import('@c2n/components/stat'),
    import('@c2n/components/status-light'),
    import('@c2n/components/status-panel'),
    import('@c2n/components/steps'),
    import('@c2n/components/table'),
    import('@c2n/components/text-field'),
    import('@c2n/components/textarea'),
    import('@c2n/components/theme-select'),
    import('@c2n/components/upload'),
    import('@c2n/feather-icons/icons/arrow-left.js'),
    import('@c2n/feather-icons/icons/check.js'),
    import('@c2n/feather-icons/icons/chevron-right.js'),
    import('@c2n/feather-icons/icons/credit-card.js'),
    import('@c2n/feather-icons/icons/download.js'),
    import('@c2n/feather-icons/icons/edit-3.js'),
    import('@c2n/feather-icons/icons/key.js'),
    import('@c2n/feather-icons/icons/lock.js'),
    import('@c2n/feather-icons/icons/log-out.js'),
    import('@c2n/feather-icons/icons/mail.js'),
    import('@c2n/feather-icons/icons/monitor.js'),
    import('@c2n/feather-icons/icons/more-horizontal.js'),
    import('@c2n/feather-icons/icons/package.js'),
    import('@c2n/feather-icons/icons/plus.js'),
    import('@c2n/feather-icons/icons/shield.js'),
    import('@c2n/feather-icons/icons/shopping-bag.js'),
    import('@c2n/feather-icons/icons/smartphone.js'),
    import('@c2n/feather-icons/icons/trending-down.js'),
    import('@c2n/feather-icons/icons/trending-up.js'),
    import('@c2n/feather-icons/icons/upload.js'),
    import('@c2n/feather-icons/icons/user-plus.js'),
    import('@c2n/feather-icons/icons/users.js'),
  ])
  return registration
}

export function C2Registry() {
  useEffect(() => {
    void registerC2Elements()
  }, [])
  return null
}
