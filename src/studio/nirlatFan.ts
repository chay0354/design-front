/**
 * The Nirlat shades that appear in the approved studio sketch (package 03, PD_Petite_Studio_Experience.html).
 * Their source is a third-party colour site, not Nirlat, so every shade enters a board as "not verified" until the
 * studio checks it against the physical fan. A code that is not here gets no HEX: nothing is guessed.
 */
export type FanShade = { code: string; name: string; hex: string }

const rows: [string, string, string][] = [
  ['NRC006', 'Soft Greige', '#E2DDCD'], ['NRC058', 'Verde', '#759171'], ['NRC063', 'Foliage', '#A2A690'],
  ['NTC073', 'Historic Morning Dew', '#AEB7AA'], ['NGY 04', 'ערפל', '#A7ACA2'],
  ['IS 0018', 'Dove White', '#E3E0D7'], ['IS 0041', 'Chinese Cherry', '#F0D8CD'], ['IS 0054', 'Wink Pink', '#F8E8E0'],
  ['IS 0061', 'Pinkathon', '#EFC0BD'], ['IS 0063', 'Impatient Heart', '#C68382'], ['IS 0077', 'Pink Softness', '#DDBABE'],
  ['IS 0084', 'Quiet Pink', '#E4BEC2'], ['IS 0092', 'Fresh Day', '#B2777A'], ['IS 0167', 'First Date', '#E5D1B9'],
  ['IS 0260', 'Cocoa Nib', '#BFA583'], ['IS 0279', 'Garden Country', '#D5C7AB'], ['IS 0290', 'Key Keeper', '#A68E67'],
  ['IS 0295', 'Spanish Cream', '#D7C6A4'], ['IS 0414', 'Plume Grass', '#C8C9B3'], ['IS 0415', 'French Pear', '#A3A483'],
  ['IS 0546', 'Paternoster', '#C9C8C7'], ['IS 0581', 'Fossilized', '#B7BAB1'], ['IS 0705', 'Bay Green', '#D6ECE1'],
  ['IS 0706', 'Filtered Forest', '#BBE1D3'], ['IS 0921', 'Waxen Moon', '#B6894D'],
]
export const FAN: FanShade[] = rows.map(([code, name, hex]) => ({ code, name, hex }))

const key = (code: string) => code.replace(/[\s-]/g, '').toUpperCase()
export const findShade = (code: string) => FAN.find((s) => key(s.code) === key(code))

/** The four shades the sketch proposes for a colour family, by the site's colour scale id. */
const FAMILY: Record<string, string[]> = {
  'soft-pinks': ['IS 0077', 'IS 0063', 'IS 0084', 'IS 0092'],
  'fresh-greens': ['IS 0706', 'NRC063', 'IS 0414', 'IS 0705'],
  'warm-natural': ['IS 0279', 'IS 0295', 'IS 0260', 'IS 0167'],
  'elegant-grays': ['IS 0546', 'IS 0581', 'NGY 04', 'IS 0018'],
  'calm-neutrals': ['NRC006', 'IS 0018', 'IS 0279', 'IS 0167'],
}
export const familyShades = (scaleId: string) => (FAMILY[scaleId] || []).map((c) => findShade(c)!)
