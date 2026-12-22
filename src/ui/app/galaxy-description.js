export function describeStar(star, distancePc, lightYearsPerParsec, number) {
  const blackHole = star.kind === 'black_hole';
  return {
    name: star.name,
    kind: blackHole
      ? 'Buraco negro supermassivo · centro da Via Láctea'
      : star.catalog
        ? 'Estrela de catálogo · ' + (star.source_name || 'HYG') + ' / J2000'
        : 'Objeto do modelo ilustrativo',
    distance:
      number(distancePc * lightYearsPerParsec, star.catalog ? 2 : 0) +
      (star.catalog ? ' anos-luz do Sol' : ' anos-luz (modelo)'),
    spectrum: blackHole
      ? 'Não se aplica — buraco negro'
      : star.spectral_type || star.spectral_class || 'Não catalogada',
    position: star.position.map((n) => number(n, 2)).join(' · ') + ' pc',
    note: blackHole
      ? 'Massa aproximada de 4 milhões de Sóis. O horizonte não emite luz: a linha tracejada é uma guia do limite teórico; a silhueta escura aparente é maior. Disco e anel luminosos são ilustrativos e ampliados, sem simulação relativística.'
      : star.catalog
        ? star.source_note ||
          'Referência J2000, coordenadas arredondadas. O movimento galáctico é ilustrativo; esta amostra não contém massa nem velocidades individuais.'
        : 'Objeto do modelo cinemático: atravessa braços de densidade e faz pequenas oscilações orbitais. Posição e cor são ilustrativas; não é uma identificação astronômica real.',
    focus: blackHole ? '◎ Aproximar horizonte de eventos' : '◎ Enquadrar estrela',
  };
}
