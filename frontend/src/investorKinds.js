/** Everyone who files a 13F is an "institution" in the data, but not all of them are funds. */
const NOT_FUNDS = {
  'berkshire-hathaway': 'Company',
  nvidia: 'Company',
  'gates-foundation': 'Foundation',
}

const LABELS = { politician: 'Politician', insider: 'Company insider', institution: 'Fund' }

export const INSTITUTIONS_LABEL = 'Funds and companies'

export const kindLabel = (id, kind) => (kind === 'institution' && NOT_FUNDS[id]) || LABELS[kind]
