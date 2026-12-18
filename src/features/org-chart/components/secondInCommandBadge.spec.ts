import { describe, expect, it } from 'vitest'
import { getSecondInCommandBadge } from '../types'

describe('getSecondInCommandBadge', () => {
  it('sin alcances (o campo ausente) no hay píldora', () => {
    expect(getSecondInCommandBadge(undefined)).toBeNull()
    expect(getSecondInCommandBadge({})).toBeNull()
    expect(getSecondInCommandBadge({ second_in_command_scopes: [] })).toBeNull()
    expect(
      getSecondInCommandBadge({ second_in_command_scopes: ['  ', ''] }),
    ).toBeNull()
  })

  it('etiqueta corta y la unidad en el título', () => {
    expect(
      getSecondInCommandBadge({ second_in_command_scopes: [' INGENIERIAS '] }),
    ).toEqual({
      label: '2.º al mando',
      title: 'Segundo al mando · INGENIERIAS',
    })
  })

  it('varias unidades se listan en el título', () => {
    expect(
      getSecondInCommandBadge({
        second_in_command_scopes: ['SABER PRO', 'PROYECCION SOCIAL'],
      })?.title,
    ).toBe('Segundo al mando · SABER PRO, PROYECCION SOCIAL')
  })
})
