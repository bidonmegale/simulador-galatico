# Graph Report - simulacao  (2027-01-01)

## Corpus Check
- 311 files · ~275,480 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2972 nodes · 6904 edges · 149 communities (131 shown, 18 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 197 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9b6591b4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Clima e expansão interestelar
- KM_PER_AU
- planets/globe.js
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- planets/planet-renderer.js
- stellar-encounters.cjs
- Projeção de impactos
- Testes do renderizador
- Teste visual de detritos
- Configuração do projeto
- Testes interestelares
- Câmera galáctica
- ease
- Corpos e rótulos
- Testes de detritos
- Materiais planetários
- stellar-launch.js
- services.js
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- Catálogo galáctico
- Disco e estrelas
- Testes de rotação
- Motor local
- ref_node_assert
- Cinema de impactos
- Responsabilidades e rótulos
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- Prévias pós-impacto
- Modelo estelar
- galaxy/galaxy-renderer.js
- Testes da dinâmica galáctica
- Oceano de magma
- História planetária
- getPlanetRenderer
- Módulos e estado
- Equilíbrio da simulação
- Comparação de impactos
- Laboratório planetário
- stellar-multiple.cjs
- Simulação de civilizações
- Consequências de colisões
- Cenários sem Sol
- Configuração TypeScript
- ref_node_path
- Geração de superfícies
- Integração contínua
- modules.cjs
- Controles planetários
- Shaders planetários
- ref_node_fs
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- globe-controls.cjs
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- domain/planets/climate.js
- validateNumber
- Terreno e gigantes
- Nuvens terrestres
- Meteoros sucessivos
- Publicação do simulador
- simulation.d.ts
- Interface de civilizações
- stellar-surface.js
- stellar-binary.cjs
- Choque de nuvens
- browser.cjs
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- impact-playback.js
- Interface de comparação
- Testes no navegador
- Conservação física
- Sucessão ecológica
- scripts
- Início de impactos
- Captura da gênese
- Prévia de detritos
- Evolução prolongada
- Superfície estelar
- application/simulation.js
- Iluminação na GPU
- Comparação de trajetórias
- Criação de corpos
- galaxy/black-hole.js
- stellar-effects.js
- Pluma de impacto
- Fusão de superfícies
- Inicialização e estilos
- Superfície pós-impacto
- black-hole-cinema.js
- units.js
- Verificação gráfica
- Configuração Prettier
- Pós-impacto na GPU
- Geração com GLES
- Tipos do navegador
- Script de execução
- Recursos da GPU
- Validação gráfica
- ref_node_assert
- stellarSystem
- ref_node_vm
- gpu-aftermath.cjs
- million-years.cjs
- galaxy/coordinates.js
- test-planet-evolution.py
- createClockController
- model.js
- build-pages.cjs
- effects
- assert
- copy
- app/scene.js
- auPerDayToKmPerSecond
- stellar-lab.js
- app/stellar-energy.js
- createComparisonController
- checkLaunch
- createStellarPlayer
- planet-textures.cjs
- shader-small-bodies.js
- black-hole-browser.cjs
- checkStellarEncounters
- comparison.cjs
- checkArrivals
- stellar-energy-browser.cjs
- stellar-binary-browser.cjs
- assert
- reading

## God Nodes (most connected - your core abstractions)
1. `getPlanetRenderer()` - 49 edges
2. `ease01()` - 48 edges
3. `KM_PER_AU` - 47 edges
4. `PlanetRenderer` - 45 edges
5. `renderGlobe()` - 41 edges
6. `startApplication()` - 41 edges
7. `randomImpact()` - 40 edges
8. `degreesToRadians()` - 34 edges
9. `G` - 34 edges
10. `mapVector()` - 33 edges

## Surprising Connections (you probably didn't know these)
- `simulate()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/conservation.cjs → src/application/simulation.js
- `simulation()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/responsibilities.cjs → src/application/simulation.js
- `angularMomentum()` --calls--> `cross()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/core/math/vectors.js
- `systemOf()` --calls--> `stellarSystem()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/domain/stars/stellar-pair.js
- `checkLaunch()` --calls--> `auPerDayToKmPerSecond()`  [EXTRACTED]
  tests/stellar-encounters.cjs → src/core/physics/units.js

## Import Cycles
- None detected.

## Communities (149 total, 18 thin omitted)

### Community 0 - "Clima e expansão interestelar"
Cohesion: 0.21
Nodes (25): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameAdvance(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure() (+17 more)

### Community 1 - "KM_PER_AU"
Cohesion: 0.12
Nodes (26): G, KM_PER_AU, diskMotion(), evolve(), nextConjunction(), validateBody(), collisions, contact() (+18 more)

### Community 2 - "planets/globe.js"
Cohesion: 0.09
Nodes (42): loadTextureDetail(), getLab(), getPlanetAssets(), blendView(), civilizationAppearance(), homeView(), surfaceClimate(), surfaceFlood() (+34 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (54): airBody, airEffect, airEvent, airSim, airView, assert, atlasContext, bodyTexture() (+46 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.23
Nodes (9): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+1 more)

### Community 5 - "laboratory/lab-ui.js"
Cohesion: 0.07
Nodes (35): radiansToDegrees(), createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createExperimentsController(), setSphereDose(), sphereHint() (+27 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.09
Nodes (21): assert, b, crater, damage(), earth(), effect, end, engine (+13 more)

### Community 8 - "planets/planet-renderer.js"
Cohesion: 0.20
Nodes (22): pickSurface(), rotateView(), spinVector(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), tiltVector(), viewMatrix() (+14 more)

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.13
Nodes (49): contactView(), drawContactSpray(), spheroidDepth(), condensationAngles, condensationOffset(), condensationShares, DEBRIS_GRAINS, debrisAccretion() (+41 more)

### Community 11 - "Testes do renderizador"
Cohesion: 0.05
Nodes (33): assert, calls, canvas, constants, contextEvents, crop, crops, deformed (+25 more)

### Community 12 - "Teste visual de detritos"
Cohesion: 0.06
Nodes (28): accreting, assert, body, cold, contacts, context, crust, datedImpact (+20 more)

### Community 13 - "Configuração do projeto"
Cohesion: 0.14
Nodes (18): devDependencies, eslint@10.17.0, globals@17.15.1, knip@6.57.0, playwright-core@1.66.1, prettier@3.10.3, rollup@4.71.1, typescript@5.9.3 (+10 more)

### Community 14 - "Testes interestelares"
Cohesion: 0.06
Nodes (29): assert, c, colony, combined, completed, copy, ctx, destination (+21 more)

### Community 15 - "Câmera galáctica"
Cohesion: 0.13
Nodes (11): createCamera(), createProjection(), focus(), orbit(), overview(), pan(), releaseFocus(), updateCamera() (+3 more)

### Community 16 - "ease"
Cohesion: 0.05
Nodes (83): blueComponent, kilonovaPower(), kilonovaScale(), redComponent, neutronOrbit(), neutronRadiusKm, contactClipSeconds, drawStellarComponent() (+75 more)

### Community 17 - "Corpos e rótulos"
Cohesion: 0.05
Nodes (40): afterRepeat, beforeLoad, changed, closePlanet, cold, companion, context, daily (+32 more)

### Community 18 - "Testes de detritos"
Cohesion: 0.07
Nodes (27): arc(), assert, bad, before, cloud, context, disk, earth (+19 more)

### Community 19 - "Materiais planetários"
Cohesion: 0.07
Nodes (27): ringlets() [GLSL], saturnRings() [GLSL], atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL] (+19 more)

### Community 20 - "stellar-launch.js"
Cohesion: 0.20
Nodes (16): predictSupernova(), circle(), contactFraction, drawEncounter(), encounterSeconds, plasma(), setupLaunch(), aim() (+8 more)

### Community 21 - "services.js"
Cohesion: 0.09
Nodes (27): MILLISECONDS_PER_DAY, isKilonovaContact(), application, createGalaxyRenderer(), createGenesis(), createLab(), createPlanetRenderer(), startApplication() (+19 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.06
Nodes (4): drawDebrisStreams(), PlanetRenderer, projectileImage(), initializeGL()

### Community 23 - "Pesquisa no laboratório"
Cohesion: 0.09
Nodes (24): act(), assert, baseline, body(), cold, context, deliverMarsCO2(), E (+16 more)

### Community 24 - "Regiões do céu"
Cohesion: 0.24
Nodes (12): bakeSky(), bakeSpiral(), drawBackdrop(), drawDistantGalaxies(), drawStarfield(), prepareSky(), localSky, skyProfile() (+4 more)

### Community 25 - "Testes de colisões"
Cohesion: 0.08
Nodes (20): afterContact, assert, body(), distanceAtLaunch, earth, env, fs, grazing (+12 more)

### Community 26 - "Tempo compartilhado"
Cohesion: 0.08
Nodes (21): assert, circular, E, emptySaved, env, escape, fs, futureDate (+13 more)

### Community 27 - "Testes estelares"
Cohesion: 0.06
Nodes (30): SOLAR_LUMINOSITY_W, assert, beforeShot, collision, created, earth(), env, expanded (+22 more)

### Community 28 - "kilonova.cjs"
Cohesion: 0.05
Nodes (43): arrivals, assert, before, binary, changed, circular, coarse, contact (+35 more)

### Community 29 - "Catálogo galáctico"
Cohesion: 0.22
Nodes (19): getExoplanets(), getGalaxyRenderer(), getInitial(), getStarCatalog(), galaxyNameOrder, indexCatalog(), normalize(), searchCatalog() (+11 more)

### Community 30 - "Disco e estrelas"
Cohesion: 0.10
Nodes (17): createAccretionPass(), orbit() [GLSL], gas() [GLSL], main() [GLSL], main() [GLSL], CENTRAL_BLACK_HOLE, diskShell(), main() [GLSL] (+9 more)

### Community 31 - "Testes de rotação"
Cohesion: 0.08
Nodes (21): assert, before, birth, calls, canvas, century, earth, engine (+13 more)

### Community 32 - "Motor local"
Cohesion: 0.09
Nodes (22): assert, bad, badOrbit, before, catalogue, counts, earth, energy (+14 more)

### Community 33 - "ref_node_assert"
Cohesion: 0.08
Nodes (21): assert, { chromium }, fs, measure(), os, { pathToFileURL }, run(), assert (+13 more)

### Community 34 - "Cinema de impactos"
Cohesion: 0.10
Nodes (20): airTarget, assert, behindLimb, commands, earth, effect, env, first (+12 more)

### Community 35 - "Responsabilidades e rótulos"
Cohesion: 0.11
Nodes (17): drawGalaxyLabels(), assert, calls, checkProjection(), clip, context, diskClips, encounter (+9 more)

### Community 36 - "Efeitos espaciais"
Cohesion: 0.13
Nodes (18): assert, ctx, first, fs, fullDyson, mirrorPanels(), moving, partialDyson (+10 more)

### Community 37 - "Interface terrestre"
Cohesion: 0.11
Nodes (9): assert, context, document, elements, frames, fs, sandbox, state (+1 more)

### Community 38 - "Lançamento estelar"
Cohesion: 0.04
Nodes (49): abandoned, afterMoon, afterReload, between, blast, byDistance, center, context (+41 more)

### Community 39 - "Consequências visuais"
Cohesion: 0.11
Nodes (18): after, assert, before, env, fs, fusion, gas, graze (+10 more)

### Community 40 - "Prévias pós-impacto"
Cohesion: 0.17
Nodes (15): decodeEarth(), overviewMap(), assert, decode(), encode(), zlib, fs, output (+7 more)

### Community 41 - "Modelo estelar"
Cohesion: 0.29
Nodes (17): getLabProfiles(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain(), ejectaGravity(), ejectaLanding(), ejectaPosition(), ejectaSlabs() (+9 more)

### Community 42 - "galaxy/galaxy-renderer.js"
Cohesion: 0.26
Nodes (19): drawBlackHole(), drawCanvasDisk(), clamp(), randomSeed(), rotationRate(), SOLAR_TURN_DAYS, TAU, armStrength() (+11 more)

### Community 43 - "Testes da dinâmica galáctica"
Cohesion: 0.11
Nodes (16): a, assert, b, disk, env, frequencies, fs, initial (+8 more)

### Community 44 - "Oceano de magma"
Cohesion: 0.11
Nodes (16): a, assert, b, bad, earth, env, fs, gas (+8 more)

### Community 45 - "História planetária"
Cohesion: 0.11
Nodes (16): after, assert, b, bad, baseline, before, E, env (+8 more)

### Community 46 - "getPlanetRenderer"
Cohesion: 0.15
Nodes (22): copy(), simulateEncounter(), createGlobeControls(), getPlanetRenderer(), createObservatoryController(), drawCometEnvelope(), observatoryFrame(), observeSite() (+14 more)

### Community 47 - "Módulos e estado"
Cohesion: 0.12
Nodes (14): arguments(), bounded(), callers(), candidates(), cross_check(), display(), excerpt(), main() (+6 more)

### Community 48 - "Equilíbrio da simulação"
Cohesion: 0.12
Nodes (16): assert, b, bad, E, earth(), env, fs, large (+8 more)

### Community 49 - "Comparação de impactos"
Cohesion: 0.12
Nodes (15): assert, earth, env, expectedScars, fs, initial, invalid, moon (+7 more)

### Community 50 - "Laboratório planetário"
Cohesion: 0.12
Nodes (15): act(), assert, bad, context, earth(), engine, fs, giants (+7 more)

### Community 51 - "stellar-multiple.cjs"
Cohesion: 0.05
Nodes (48): acceleration(), advanced, angularMomentum(), assert, binary, bodyNamed(), changedPair, checkForces() (+40 more)

### Community 52 - "Simulação de civilizações"
Cohesion: 0.13
Nodes (15): act(), assert, bad, before, body(), earth, engine, env (+7 more)

### Community 53 - "Consequências de colisões"
Cohesion: 0.12
Nodes (14): assert, b, badReport, before, collision, engine, entry, env (+6 more)

### Community 54 - "Cenários sem Sol"
Cohesion: 0.12
Nodes (15): assert, before, earth, env, fs, reference, removed, restored (+7 more)

### Community 55 - "Configuração TypeScript"
Cohesion: 0.12
Nodes (14): compilerOptions, allowJs, checkJs, lib, module, moduleResolution, noEmit, resolveJsonModule (+6 more)

### Community 56 - "ref_node_path"
Cohesion: 0.10
Nodes (15): path, entries, flowEntries, flowTiles, fs, path, tiles, entries (+7 more)

### Community 57 - "Geração de superfícies"
Cohesion: 0.13
Nodes (13): canvas, crypto, env, fs, gl, initial, names, path (+5 more)

### Community 58 - "Integração contínua"
Cohesion: 0.14
Nodes (13): runs-on, steps, jobs, check, name, on, permissions, contents (+5 more)

### Community 59 - "modules.cjs"
Cohesion: 0.13
Nodes (14): allowed, assert, bodies, circle, first, fs, lab, orbitalState (+6 more)

### Community 62 - "ref_node_fs"
Cohesion: 0.13
Nodes (11): buildOffline(), buildBrowserSources(), compile(), entries, fs, path, { rollup }, root (+3 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.14
Nodes (12): assert, context, film, from, fs, millennium, originals, playback (+4 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (5): FixtureTest, locations(), ProjectTest, query(), snapshot()

### Community 66 - "globe-controls.cjs"
Cohesion: 0.10
Nodes (17): assert, env, first, free, fs, initial, key(), larger (+9 more)

### Community 67 - "Navegação da interface"
Cohesion: 0.35
Nodes (13): createNavigationController(), beginCameraTransition(), buildList(), enterSystem(), navigationSpeed(), normalizeSearch(), sceneOrigin(), selectBody() (+5 more)

### Community 68 - "Exoplanetas e órbitas"
Cohesion: 0.15
Nodes (12): assert, data, env, fs, invalid, jBody, jCopy, jSim (+4 more)

### Community 69 - "Estratégia galáctica"
Cohesion: 0.15
Nodes (11): assert, ctx, destinations, fs, loaded, saved, sim, snap (+3 more)

### Community 70 - "domain/planets/climate.js"
Cohesion: 0.20
Nodes (30): auPerDayToMetersPerSecond(), DAYS_PER_JULIAN_YEAR, STEFAN_BOLTZMANN_SI, absorbedFlux(), analyse(), analyseGiant(), co2Inventory(), ensure() (+22 more)

### Community 71 - "validateNumber"
Cohesion: 0.35
Nodes (13): addBody(), isHexColor(), validateNumber(), validateSimulationSpeed(), validateVector(), compactKinds, massBalance(), migrateClock() (+5 more)

### Community 72 - "Terreno e gigantes"
Cohesion: 0.17
Nodes (11): giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL], giantWeather() [GLSL] (+3 more)

### Community 73 - "Nuvens terrestres"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 74 - "Meteoros sucessivos"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 75 - "Publicação do simulador"
Cohesion: 0.05
Nodes (40): afterFeeding, approaching, assert, bare, base, binary, center(), contact (+32 more)

### Community 76 - "simulation.d.ts"
Cohesion: 0.07
Nodes (41): AddBody, BodyInput, CommandData, Evolve, LabAction, NumericInput, ScreenCommand, ScreenOptions (+33 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.42
Nodes (9): getInterstellar(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization(), updateOutpost() (+1 more)

### Community 78 - "stellar-surface.js"
Cohesion: 0.24
Nodes (13): inputs, interstellar, lab, evolveTemperature(), areaMeters2(), damageLife(), depositPulse(), escapeGas() (+5 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.06
Nodes (33): stellarPair(), assert, center, collision, context, copy(), created, ellipse (+25 more)

### Community 80 - "Choque de nuvens"
Cohesion: 0.18
Nodes (10): assert, coast, env, fs, point, pushed, renderer, source (+2 more)

### Community 81 - "browser.cjs"
Cohesion: 0.16
Nodes (16): assert, checkEdition(), launchEarth(), checkFirstImpact(), checkStellarCamera(), checkSupernovaLight(), pixels(), sample() (+8 more)

### Community 82 - "Alvos de meteoros"
Cohesion: 0.18
Nodes (9): assert, before, cases, earth, engine, env, fs, surfaceEntry (+1 more)

### Community 83 - "Projetos espaciais"
Cohesion: 0.18
Nodes (9): assert, b, bad, c, ctx, fs, power, sim (+1 more)

### Community 84 - "Composição de projéteis"
Cohesion: 0.20
Nodes (7): action, assert, c, fs, projectile, sim, vm

### Community 85 - "impact-playback.js"
Cohesion: 0.21
Nodes (20): getCollisions(), setSharedUniforms(), activeImpacts(), beginImpactFrame(), hasActiveEffects(), impactView(), observeImpacts(), sceneImpacts() (+12 more)

### Community 87 - "Testes no navegador"
Cohesion: 0.50
Nodes (3): stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 88 - "Conservação física"
Cohesion: 0.40
Nodes (4): plateFault() [GLSL], mergingWorld() [GLSL], exposedImpactMaterial() [GLSL], giantSlabs() [GLSL]

### Community 89 - "Sucessão ecológica"
Cohesion: 0.20
Nodes (8): assert, b, c, ctx, fs, saved, sim, vm

### Community 90 - "scripts"
Cohesion: 0.14
Nodes (14): scripts, benchmark, build, check, format, format:check, lint, prebenchmark (+6 more)

### Community 91 - "Início de impactos"
Cohesion: 0.22
Nodes (6): assert, code, earth, environment(), fs, vm

### Community 92 - "Captura da gênese"
Cohesion: 0.50
Nodes (3): contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

### Community 93 - "Prévia de detritos"
Cohesion: 0.23
Nodes (15): projectedBodyRadius(), separateStellarMarkers(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels(), drawComet() (+7 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.13
Nodes (38): METERS_PER_AU, SECONDS_PER_DAY, breaksMoon(), disperseRings(), formBelt(), hasRings(), startExposure(), startStellarEffects() (+30 more)

### Community 95 - "Superfície estelar"
Cohesion: 0.29
Nodes (6): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL]

### Community 96 - "application/simulation.js"
Cohesion: 0.14
Nodes (38): updateCatalog(), encounterBlackHole(), launchCollision(), launchDemoImpact(), releaseMoons(), applyStellarExperiment(), createStellarBinary(), directBinaryImpact() (+30 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.20
Nodes (22): advanceBase(), basePower(), build(), conquer(), fresh(), launch(), launchOrigin(), luminosity() (+14 more)

### Community 99 - "Criação de corpos"
Cohesion: 0.14
Nodes (11): assert, crypto, env, fs, manifest, renderer, rgb, rgba (+3 more)

### Community 101 - "stellar-effects.js"
Cohesion: 0.26
Nodes (11): events, item(), labels, population, setupStellarEffects(), showFronts(), showHistory(), showWorld() (+3 more)

### Community 102 - "Pluma de impacto"
Cohesion: 0.40
Nodes (4): impactVolume() [GLSL], plumeDensity() [GLSL], surfaceWorld() [GLSL], toView() [GLSL]

### Community 103 - "Fusão de superfícies"
Cohesion: 0.33
Nodes (5): composeImpact() [GLSL], addGrazingEmission() [GLSL], grazingEmission() [GLSL], giantRingDensity() [GLSL], composeSurface() [GLSL]

### Community 104 - "Inicialização e estilos"
Cohesion: 0.47
Nodes (4): loadingDialog, loadPlanetTextures(), runGameScripts(), startGame()

### Community 105 - "Superfície pós-impacto"
Cohesion: 0.14
Nodes (13): assert, cinema, files, forbidden, fs, html, initial, launcher (+5 more)

### Community 106 - "black-hole-cinema.js"
Cohesion: 0.13
Nodes (24): breakupDays(), ringExtent(), collapseSeconds, drawBlackHoleEncounter(), drawCollapse(), drawFallback(), drawHole(), drawLimit() (+16 more)

### Community 107 - "units.js"
Cohesion: 0.19
Nodes (15): integrate(), accelerationsFor(), EARTH_MASS_IN_SOLAR_MASSES, EARTH_RADIUS_KM, GRAVITATIONAL_CONSTANT_SI, LIGHT_KM_PER_SECOND, SOLAR_RADIUS_KM, closestBinary() (+7 more)

### Community 108 - "Verificação gráfica"
Cohesion: 0.27
Nodes (15): gameValidate(), projectileComposition(), finite(), maxStellarEvents, frontsOf(), historyOf(), initialValues, limits (+7 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 114 - "Recursos da GPU"
Cohesion: 0.17
Nodes (11): arc(), channels(), createTimePlayback(), mix(), assert, ejecta, flux, near() (+3 more)

### Community 118 - "ref_node_assert"
Cohesion: 0.09
Nodes (16): assert, checkAccretion(), fs, [mode, file], assert, before, contact, elements (+8 more)

### Community 119 - "stellarSystem"
Cohesion: 0.14
Nodes (33): availableCompanionName(), binaryMembers(), companionNumber(), describePair(), describeSystem(), newCompanion(), nextCompanionId(), predictBinary() (+25 more)

### Community 120 - "ref_node_vm"
Cohesion: 0.09
Nodes (16): assert, env, fs, names, vm, assert, context, fs (+8 more)

### Community 121 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 122 - "million-years.cjs"
Cohesion: 0.25
Nodes (6): assert, ctx, fs, result, sim, vm

### Community 123 - "galaxy/coordinates.js"
Cohesion: 0.15
Nodes (13): LIGHT_YEARS_PER_PARSEC, colors, makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic(), assert, catalog, getContext() (+5 more)

### Community 125 - "createClockController"
Cohesion: 0.42
Nodes (7): createLocalSimulation(), createTimePlayback(), getTimeWorker(), createClockController(), adaptiveSpeedLimit(), advanceTimeInWorker(), updateAdaptiveTime()

### Community 126 - "model.js"
Cohesion: 0.13
Nodes (32): auPerDayToKmPerSecond(), degreesToRadians(), SOLAR_MASS_KG, captureInOrbit(), fuse(), grazingContact(), separateWorlds(), inputs (+24 more)

### Community 128 - "build-pages.cjs"
Cohesion: 0.17
Nodes (8): fs, html, { maps }, path, preload, scripts, source, textures

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "app/scene.js"
Cohesion: 0.34
Nodes (11): orbitalReference(), markBarycenter(), createSceneController(), drawFocusedWorld(), drawScene(), focusedWorld(), zoom(), pickBody() (+3 more)

### Community 133 - "auPerDayToKmPerSecond"
Cohesion: 0.43
Nodes (7): getComets(), createCreationController(), choosePreset(), moonDefaults(), orbitPreviewPoint(), updateFriendlyOrbit(), updateReplacement()

### Community 134 - "stellar-lab.js"
Cohesion: 0.20
Nodes (22): luminositySolar(), predictExperiment(), stellarValues(), blackHoleText(), distanceKm(), massText(), outcomes, setupBlackHoleLab() (+14 more)

### Community 135 - "app/stellar-energy.js"
Cohesion: 0.33
Nodes (9): compact, decimal, drawHistory(), duration(), measure(), setupStellarEnergy(), showTemperature(), signed (+1 more)

### Community 136 - "createComparisonController"
Cohesion: 0.33
Nodes (7): createOrbitComparison(), createComparisonController(), receiveOrbitComparison(), startOrbitComparison(), stopOrbitComparison(), updateComparisonReadout(), updateImpactHistory()

### Community 137 - "checkLaunch"
Cohesion: 0.39
Nodes (9): assert, central(), checkLaunch(), checkRestore(), clock(), copy(), near(), reopen() (+1 more)

### Community 138 - "createStellarPlayer"
Cohesion: 0.39
Nodes (5): createStellarPlayer(), close(), play(), returnToLab(), showActions()

### Community 139 - "planet-textures.cjs"
Cohesion: 0.24
Nodes (9): fs, path, asImage(), buildPlanetTextures(), fs, path, portableTextures(), staticDir (+1 more)

### Community 141 - "black-hole-browser.cjs"
Cohesion: 0.44
Nodes (8): assert, checkCollapse(), checkEncounter(), checkMobileBlackHole(), { pathToFileURL }, primary(), sampleLight(), waitForResult()

### Community 142 - "checkStellarEncounters"
Cohesion: 0.31
Nodes (4): assert, checkStellarEncounters(), sampleMerger(), samplePreviewNames()

### Community 143 - "comparison.cjs"
Cohesion: 0.25
Nodes (4): assert, env, fs, vm

### Community 144 - "checkArrivals"
Cohesion: 0.43
Nodes (6): assert, checkArrivals(), effects(), event(), focus(), sampleRings()

### Community 145 - "stellar-energy-browser.cjs"
Cohesion: 0.62
Nodes (6): assert, checkCooling(), checkRestoredCurve(), checkThermalPreview(), earth(), showReadings()

### Community 146 - "stellar-binary-browser.cjs"
Cohesion: 1.00
Nodes (3): assert, checkMultipleStars(), checkStellarBinary()

## Knowledge Gaps
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `KM_PER_AU` connect `KM_PER_AU` to `Clima e expansão interestelar`, `laboratory/lab-ui.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `ease`, `stellar-launch.js`, `services.js`, `kilonova.cjs`, `Lançamento estelar`, `Modelo estelar`, `validateNumber`, `Publicação do simulador`, `stellar-binary.cjs`, `impact-playback.js`, `Interface de comparação`, `Prévia de detritos`, `Evolução prolongada`, `application/simulation.js`, `black-hole-cinema.js`, `units.js`, `stellarSystem`, `model.js`, `app/scene.js`, `stellar-lab.js`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `KM_PER_AU` be split into smaller, more focused modules?**
  _Cohesion score 0.11932773109243698 - nodes in this community are weakly interconnected._
- **Why does `degreesToRadians()` connect `model.js` to `Clima e expansão interestelar`, `planets/globe.js`, `laboratory/lab-ui.js`, `planets/planet-renderer.js`, `Disco e estrelas`, `galaxy/galaxy-renderer.js`, `getPlanetRenderer`, `Controles planetários`, `validateNumber`, `impact-playback.js`, `application/simulation.js`, `galaxy/black-hole.js`, `units.js`, `stellarSystem`, `auPerDayToKmPerSecond`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `planets/globe.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08587570621468926 - nodes in this community are weakly interconnected._
- **Why does `PlanetRenderer` connect `Perfis climáticos` to `planets/globe.js`, `planets/planet-renderer.js`, `Projeção de impactos`, `simulation.d.ts`, `impact-playback.js`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.03896103896103896 - nodes in this community are weakly interconnected._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07183673469387755 - nodes in this community are weakly interconnected._