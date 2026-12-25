import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, inspect, languages, openWith, themes } from './helpers'
import { clock, machine } from './runs'

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768
const floorOf = (page: Page) => page.getByRole('region', { name: 'Lantai pabrik' })
const drawn = (page: Page, name: string) =>
  floorOf(page).getByRole('button', { name: new RegExp(`^${name},`) })

/** Desktop shows the settings of a new machine at once, a tablet when it is tapped. */
async function add(page: Page, name: string) {
  await page.getByRole('button', { name: `Tambah ${name}` }).click()
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await page.getByRole('button', { name: 'Selesai' }).click()
  }
}

async function begin(page: Page, button: string) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Rancang pabrik' }).click()
  await page.getByRole('button', { name: button, exact: true }).click()
  await expect(page.getByRole('region', { name: 'Lantai pabrik' })).toBeVisible()
}

test('a factory can be built from nothing, saved, run, and broken', async ({ page }) => {
  test.skip(isPhone(page), 'phones can only view')
  await begin(page, 'Lantai kosong')
  await expect(page.getByText('Belum ada mesin.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Jalankan pabrik' })).toBeDisabled()

  await add(page, 'Mesin satuan')
  await drawn(page, 'Mesin satuan').click()
  await page.getByLabel('Nama mesin').pressSequentially('Gergaji <b>besar</b>')
  await page.getByRole('button', { name: 'Selesai' }).click()
  // The whole name is one step back, not its last letter.
  await page.getByRole('button', { name: 'Urungkan' }).click()
  await expect(drawn(page, 'Mesin satuan')).toBeVisible()
  await drawn(page, 'Mesin satuan').click()
  await page.getByLabel('Nama mesin').fill('Gergaji <b>besar</b>')
  await page.getByRole('button', { name: 'Selesai' }).click()
  await add(page, 'Pemeriksaan')
  await add(page, 'Mesin satuan')
  await expect(page.getByText('Pabrik siap dijalankan.')).toBeVisible()

  // A number that is not allowed is refused on the spot.
  await drawn(page, 'Pemeriksaan').click()
  await page.getByLabel('Stasiun berdampingan').fill('5000')
  await expect(page.getByRole('alert')).toContainText('Isi angka dari 1 sampai')
  await page.getByLabel('Stasiun berdampingan').fill('1')

  // A unit that does not match is explained beside the machine.
  await page.locator('fieldset select').first().selectOption('bottle')
  await page.getByRole('button', { name: 'Selesai' }).click()
  await expect(
    floorOf(page).getByRole('button', { name: /Gergaji.*Masalah: Menghasilkan buah/ }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Jalankan pabrik' })).toBeDisabled()
  await page.getByRole('button', { name: 'Urungkan' }).click()
  await expect(page.getByText('Pabrik siap dijalankan.')).toBeVisible()

  await page.getByLabel('Nama pabrik').fill('Pabrik uji')
  await page.getByRole('button', { name: 'Jalankan pabrik' }).click()
  await expect(clock(page)).toBeVisible()
  await expect(page.locator('h1')).toHaveText('Pabrik uji')
  await expect(machine(page, 'Gergaji <b>besar</b>')).toBeVisible()
  await page.getByRole('group', { name: 'Gergaji' }).getByRole('button', { name: 'Macet' }).click()
  await expect(page.locator('[role=button][data-state=down]')).toBeVisible()

  // It is still there after a reload, with its run.
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Pabrik uji')
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Pabrik uji' })).toHaveCount(2)
})

test('machines can be dragged and connected on the floor', async ({ page }) => {
  test.skip(isPhone(page), 'phones can only view')
  await begin(page, 'Lantai kosong')
  await add(page, 'Mesin satuan')

  // From the palette straight to a place on the floor.
  await page.evaluate(() => window.scrollTo(0, 0))
  const floor = await floorOf(page).boundingBox()
  const button = await page.getByRole('button', { name: 'Tambah Pemeriksaan' }).boundingBox()
  if (!floor || !button) throw new Error('nothing to drag')
  await page.mouse.move(button.x + 20, button.y + 20)
  await page.mouse.down()
  await page.mouse.move(floor.x + 300, floor.y + 150, { steps: 5 })
  await page.mouse.up()
  await expect(drawn(page, 'Pemeriksaan')).toHaveCount(1)
  await expect(page.getByText('Masalah yang harus diperbaiki: 2')).toBeVisible()

  const handle = await page
    .getByRole('button', { name: 'Hubungkan Mesin satuan ke mesin berikutnya' })
    .boundingBox()
  const goal = await drawn(page, 'Pemeriksaan').boundingBox()
  if (!handle || !goal) throw new Error('nothing to connect')
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(goal.x + 60, goal.y + 30, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByText('Pabrik siap dijalankan.')).toBeVisible()

  // With the keyboard: move, disconnect by removing, take it back.
  await drawn(page, 'Pemeriksaan').focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect
    .poll(async () => (await drawn(page, 'Pemeriksaan').boundingBox())?.y ?? 0)
    .toBeGreaterThan(goal.y + 20)
  await page.keyboard.press('Delete')
  await expect(drawn(page, 'Pemeriksaan')).toHaveCount(0)
  await page.getByRole('button', { name: 'Urungkan' }).click()
  await expect(drawn(page, 'Pemeriksaan')).toHaveCount(1)

  // Leaving asks first.
  await page.getByRole('link', { name: 'Lini' }).first().click()
  await expect(page.getByRole('heading', { name: 'Perubahan belum disimpan' })).toBeVisible()
  await page.getByRole('button', { name: 'Tetap di sini' }).click()
  await expect(drawn(page, 'Pemeriksaan')).toHaveCount(1)
})

test('a copy can be shared as a link and as a file', async ({ page, browser }) => {
  test.skip(isPhone(page), 'phones can only view')
  await begin(page, 'Salin Furnitur')
  await expect(page.locator('h1')).toHaveText('Salinan Furnitur')
  await expect(page.getByText('Pabrik siap dijalankan.')).toBeVisible()
  await page.getByRole('button', { name: 'Bagikan' }).click()
  const field = page.getByLabel('Tautan')
  await expect(field).toHaveValue(/\/shared#[\w-]{100,}/)
  const link = await field.inputValue()
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Unduh file' }).click(),
  ])

  // Somebody else opens the link, on a browser that has never seen it.
  const other = await browser.newContext({ locale: 'id-ID' })
  const theirs = await other.newPage()
  await theirs.goto(link)
  await expect(theirs.locator('h1')).toHaveText('Salinan Furnitur')
  await theirs.getByRole('button', { name: 'Simpan ke pabrik saya' }).click()
  await theirs.getByRole('button', { name: 'Jalankan pabrik' }).click()
  await expect(clock(theirs)).toBeVisible()
  await expect(machine(theirs, 'Perakitan')).toBeVisible()

  // The file does the same, and a broken one is refused.
  const content = readFileSync(await file.path(), 'utf8')
  await theirs.goto('/builder')
  const picker = theirs.locator('input[type=file]')
  await picker.setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from(content.replace(/"perHour":[\d.]+/, '"perHour":1e99')),
  })
  await expect(theirs.getByRole('alert')).toContainText('di luar batas')
  await picker.setInputFiles({
    name: 'good.json',
    mimeType: 'application/json',
    buffer: Buffer.from(content),
  })
  await expect(theirs.locator('h1')).toHaveText('Salinan Furnitur')
  await theirs.goto('/')
  await expect(theirs.getByRole('link', { name: 'Ubah Salinan Furnitur' })).toHaveCount(2)
  await other.close()
})

test('a changed factory does not continue its old run, and deleting removes everything', async ({
  page,
}) => {
  test.skip(isPhone(page), 'phones can only view')
  await begin(page, 'Salin Elektronik')
  await page.getByRole('button', { name: 'Jalankan pabrik' }).click()
  await expect(clock(page)).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Lanjutkan' })).toBeVisible()

  await page.getByRole('link', { name: 'Ubah Salinan Elektronik' }).click()
  await page.getByLabel('Nama pabrik').fill('Lebih cepat')
  await expect(page.getByText(/Run yang tersimpan akan hilang/)).toBeVisible()
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Tersimpan' })).toBeDisabled()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Lebih cepat' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lanjutkan' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Ubah Lebih cepat' }).click()
  await page.getByRole('button', { name: 'Hapus pabrik' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus pabrik' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Lebih cepat' })).toHaveCount(0)
})

test('a factory made in one tab shows up in the other', async ({ page, context }) => {
  test.skip(isPhone(page), 'phones can only view')
  const other = await context.newPage()
  await other.goto('/')
  await expect(other.getByRole('link', { name: 'Rancang pabrik' })).toBeVisible()
  await begin(page, 'Salin Biskuit')
  // Without loading the page again.
  await other.getByRole('link', { name: 'Rancang pabrik' }).click()
  await other.getByRole('link', { name: 'Lini' }).first().click()
  await expect(other.getByRole('heading', { name: 'Salinan Biskuit' })).toBeVisible()
})

for (const code of ['', '#', '#not-a-factory', '#%3Cscript%3E', `#${'A'.repeat(50_000)}`]) {
  test(`a broken link is explained: ${code.slice(0, 16) || 'nothing'}`, async ({ page }) => {
    const problems = collectProblems(page)
    await page.goto(`/shared${code}`)
    await expect(page.getByText('Pabrik ini tidak bisa dibuka')).toBeVisible()
    expect(problems).toEqual([])
  })
}

test('phones show a factory and run it, but do not change it', async ({ page, browser }) => {
  test.skip(!isPhone(page), 'only for phones')
  await page.goto('/builder')
  await expect(page.getByText(/Di ponsel, pabrik hanya bisa dilihat/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lantai kosong' })).toHaveCount(0)

  const desk = await browser.newContext({ locale: 'id-ID', viewport: { width: 1200, height: 800 } })
  const wide = await desk.newPage()
  await begin(wide, 'Salin Garmen')
  await wide.getByRole('button', { name: 'Bagikan' }).click()
  await expect(wide.getByLabel('Tautan')).toHaveValue(/#/)
  const link = await wide.getByLabel('Tautan').inputValue()
  await desk.close()

  await page.goto(link)
  await page.getByRole('button', { name: 'Simpan ke pabrik saya' }).click()
  await expect(page.getByText(/Di ponsel, pabrik hanya bisa dilihat/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Simpan', exact: true })).toHaveCount(0)
  await expect(page.getByRole('img', { name: /^Jahit,/ })).toBeVisible()
  await page.getByRole('button', { name: 'Jalankan pabrik' }).click()
  await expect(clock(page)).toBeVisible()
})

const words = {
  id: { copy: 'Salin Furnitur', share: 'Bagikan' },
  en: { copy: 'Copy Furniture', share: 'Share' },
  zh: { copy: '复制家具', share: '分享' },
}
for (const language of languages) {
  for (const theme of themes) {
    test(`the builder is readable in ${language}, ${theme}`, async ({ page, hasTouch }) => {
      const problems = collectProblems(page)
      await openWith(page, '/builder', language, theme)
      await inspect(page, hasTouch)
      if (isPhone(page)) return
      await page.getByRole('button', { name: words[language].copy, exact: true }).click()
      await expect(page.locator('svg [aria-pressed]').first()).toBeVisible()
      await inspect(page, hasTouch)
      // With a machine chosen and a problem showing.
      await page.locator('svg g[aria-pressed]').nth(5).focus()
      await page.keyboard.press('Enter')
      await page.locator('fieldset select').first().selectOption('bottle')
      await inspect(page, hasTouch)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: words[language].share, exact: true }).click()
      await expect(page.getByRole('dialog').locator('input')).toHaveValue(/#/)
      await inspect(page, hasTouch)
      expect(problems).toEqual([])
    })
  }
}
