import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { parseCardDetail, toNumber } from '../../scripts/scraper/parsers/detail'

const leader = parseCardDetail(readFileSync('tests/fixtures/detail-leader.html', 'utf8'))
const senzaCombo = parseCardDetail(readFileSync('tests/fixtures/detail-battle-no-combo.html', 'utf8'))
const conCombo = parseCardDetail(readFileSync('tests/fixtures/detail-battle-combo.html', 'utf8'))
const energy = parseCardDetail(readFileSync('tests/fixtures/detail-energy-marker.html', 'utf8'))
const skillSpezzata = parseCardDetail(readFileSync('tests/fixtures/detail-skill-wrap.html', 'utf8'))

test('il Leader ha due facce con power diversi', () => {
  expect(leader.cardNo).toBe('FB11-001')
  expect(leader.cardType).toBe('LEADER')
  expect(leader.rarity).toBe('L')
  expect(leader.faces).toHaveLength(2)

  const front = leader.faces.find((f) => f.side === 'FRONT')!
  const back = leader.faces.find((f) => f.side === 'BACK')!
  expect(front.power).toBe(15000)
  expect(back.power).toBe(20000)
})

test('le skill sono separate per faccia e spezzate sui <br>', () => {
  const front = leader.faces.find((f) => f.side === 'FRONT')!
  const back = leader.faces.find((f) => f.side === 'BACK')!

  expect(front.skills).toHaveLength(2)
  expect(back.skills).toHaveLength(2)
  expect(front.skills[0]).toMatch(/^\[When Attacking\]/)
  expect(back.skills[1]).toMatch(/^\[Auto\]/)
  expect(front.skills[1]).not.toBe(back.skills[1])
})

test('il dettaglio espone l\'URL del fronte e quello del retro', () => {
  const perLato = Object.fromEntries(leader.images.map((i) => [i.side, i.sourceUrl]))

  expect(perLato.FRONT).toBe('https://www.dbs-cardgame.com/fw/images/cards/card/en/FB11-001_f.webp')
  expect(perLato.BACK).toBe('https://www.dbs-cardgame.com/fw/images/cards/card/en/FB11-001_b.webp')
})

test('anche una carta a faccia singola espone il proprio URL immagine', () => {
  // Markup diverso dai Leader: una sola <img> figlia diretta di .cardImage.
  expect(senzaCombo.images).toHaveLength(1)
  expect(senzaCombo.images[0]).toEqual({
    side: 'FRONT',
    sourceUrl: 'https://www.dbs-cardgame.com/fw/images/cards/card/en/FB11-002.webp',
  })
})

test('i traits sono separati per faccia', () => {
  const front = leader.faces.find((f) => f.side === 'FRONT')!
  expect(front.traits).toEqual(['Saiyan'])
})

test('un trattino diventa null, non zero', () => {
  expect(senzaCombo.faces[0].comboPower).toBeNull()
  expect(leader.faces[0].cost).toBeNull()
  expect(leader.faces[0].specifiedCost).toEqual([])
})

test('il trattino nel costo di Battle ed Extra indica costo zero', () => {
  const html = readFileSync('tests/fixtures/detail-battle-no-combo.html', 'utf8').replace(
    '<h6>Cost</h6>\n                <div class="data">3</div>',
    '<h6>Cost</h6>\n                <div class="data">-</div>',
  )

  expect(parseCardDetail(html).faces[0].cost).toBe(0)
})

test('il combo power valorizzato viene letto come numero', () => {
  expect(conCombo.cardNo).toBe('FB11-020')
  expect(conCombo.faces[0].comboPower).toBe(5000)
  expect(conCombo.faces[0].cost).toBe(1)
})

test('il costo specificato è la lista delle icone colore', () => {
  expect(senzaCombo.faces[0].specifiedCost).toEqual(['R', 'R'])
  expect(senzaCombo.faces[0].color).toBe('Red')
  expect(senzaCombo.faces[0].traits.sort()).toEqual(['Earthling', 'Saiyan'])
})

test('una Energy Marker non ha rarità né colore e ha una sola faccia', () => {
  expect(energy.cardNo).toBe('E-01')
  expect(energy.cardType).toBe('ENERGY_MARKER')
  expect(energy.rarity).toBeNull()
  expect(energy.faces).toHaveLength(1)
  expect(energy.faces[0].color).toBeNull()
  expect(energy.faces[0].traits).toEqual([])
})

test('la provenienza viene letta dalla cella "Where to get it"', () => {
  expect(senzaCombo.obtainedFrom).toBe('BOOSTER PACK -BRIGHTNESS OF HOPE- [FB11]')
})

test('toNumber accetta numeri interi e con separatore delle migliaia, rifiuta i trattini e i valori ambigui', () => {
  expect(toNumber('15000')).toBe(15000)
  expect(toNumber('15,000')).toBe(15000)
  expect(toNumber('-')).toBeNull()
  expect(toNumber('10 (nota 5)')).toBeNull()
})

// SB01-032: il sito spezza una skill su un <br> puramente di impaginazione.
// Il frammento dopo il <br> non inizia con nessun marcatore di nuova skill
// ([, (, ・, 《): va riunito alla skill precedente, non trattato come voce
// separata.
test('un <br> di solo a-capo dentro una skill viene riunito, non trattato come nuova skill', () => {
  expect(skillSpezzata.cardNo).toBe('SB01-032')
  const front = skillSpezzata.faces.find((f) => f.side === 'FRONT')!
  expect(front.skills).toHaveLength(1)
  expect(front.skills[0]).toMatch(/^\[Activate Main\]/)
  expect(front.skills[0]).toMatch(/you don't have to pay the cost\.$/)
})

test('normale spezzamento multi-skill sui <br> resta inalterato (fixture Leader)', () => {
  const front = leader.faces.find((f) => f.side === 'FRONT')!
  const back = leader.faces.find((f) => f.side === 'BACK')!
  // Asserzioni su struttura ed etichette, non sul testo integrale: le skill
  // sono materiale protetto di Bandai e AGENTS.md ne vieta la copia nei test.
  // Quello che questo test deve garantire è che i <br> producano DUE voci
  // distinte invece di una sola concatenata, e quello si vede dal conteggio e
  // dalle etichette iniziali.
  expect(front.skills).toHaveLength(2)
  expect(front.skills[0]).toMatch(/^\[When Attacking\]/)
  expect(front.skills[1]).toMatch(/^\[Awaken\] \(Can be activated during \[Activate Main\/Battle\]/)
  expect(back.skills).toHaveLength(2)
})

test('una cella obbligatoria assente (etichetta spostata) fa fallire il parser invece di restituire null/[]', () => {
  const html = readFileSync('tests/fixtures/detail-battle-no-combo.html', 'utf8').replace(
    '<h6>Power</h6>',
    '<h6>Puissance</h6>',
  )
  expect(() => parseCardDetail(html)).toThrow(/cella «Power» assente/)
})

/**
 * Il sito serve alcune entita HTML doppiamente codificate, con l'ampersand
 * FULLWIDTH (`＆#039;`): per l'HTML sono testo qualunque, quindi cheerio non
 * le tocca e finivano in database cosi come sono.
 */
test('le entita con ampersand fullwidth vengono decodificate', () => {
  const d = parseCardDetail(readFileSync('tests/fixtures/detail-entita-fullwidth.html', 'utf8'))
  const skill = d.faces.find((f) => f.side === 'FRONT')!.skills.join(' ')
  expect(skill).not.toContain('＆')
  expect(skill).toContain("opponent's")
})

/**
 * Due carte hanno il testo rotto nei byte del sito, non nel nostro parser:
 * un frammento di markup incollato dentro un nome, e un nome a cui manca
 * l'apertura. Sono errori del CMS di Bandai, non refusi stampati sulle carte.
 */
test('il markup finito dentro un nome di carta viene ricucito', () => {
  const d = parseCardDetail(readFileSync('tests/fixtures/detail-markup-nel-nome.html', 'utf8'))
  const skill = d.faces.find((f) => f.side === 'FRONT')!.skills.join(' ')
  expect(skill).not.toContain('</span>')
  expect(skill).toContain('<Gotenks>')
})

test('il nome mutilato dalla fonte viene ripristinato', () => {
  const d = parseCardDetail(readFileSync('tests/fixtures/detail-nome-mutilato.html', 'utf8'))
  const skill = d.faces.find((f) => f.side === 'FRONT')!.skills.join(' ')
  expect(skill).not.toContain('or : Childhood>')
  expect(skill).toContain('<Son Goku : Childhood>')
})

/**
 * Due frasi complete di fila, la seconda delle quali non inizia con un
 * marcatore di skill: senza il controllo «la frase precedente e finita» la
 * ricucitura le fondeva in una riga sola. E l'errore opposto a quello che
 * l'euristica deve risolvere, e sfuggiva perche il database era piu vecchio
 * dell'euristica stessa.
 */
test('due frasi complete di fila restano due skill distinte', () => {
  const d = parseCardDetail(readFileSync('tests/fixtures/detail-energy-marker.html', 'utf8'))
  const skills = d.faces.find((f) => f.side === 'FRONT')!.skills
  expect(skills).toHaveLength(2)
  expect(skills[0]).toMatch(/\.$/)
  expect(skills[1]).toMatch(/^Removing/)
})
