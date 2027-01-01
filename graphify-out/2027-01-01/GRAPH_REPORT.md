# Graph Report - simulacao  (2027-01-01)

## Corpus Check
- 316 files · ~278,754 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3019 nodes · 7039 edges · 150 communities (133 shown, 17 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 199 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4ba55da0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Clima e expansão interestelar
- KM_PER_AU
- stars/kilonova.js
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- getPlanetRenderer
- stellar-encounters.cjs
- Projeção de impactos
- Testes do renderizador
- Teste visual de detritos
- Configuração do projeto
- Testes interestelares
- GalaxyRenderer
- ease
- Corpos e rótulos
- Testes de detritos
- getPlanetRenderer
- modules.cjs
- application/simulation.js
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- Catálogo galáctico
- webgl.js
- Testes de rotação
- Motor local
- benchmark.cjs
- Cinema de impactos
- black-hole-cinema.js
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- planet-textures.cjs
- impact-overlay.js
- ref_node_path
- Testes da dinâmica galáctica
- Oceano de magma
- História planetária
- impact-encounter.js
- Módulos e estado
- Equilíbrio da simulação
- Comparação de impactos
- Laboratório planetário
- stellar-multiple.cjs
- Simulação de civilizações
- Consequências de colisões
- Cenários sem Sol
- Configuração TypeScript
- meteors.js
- Geração de superfícies
- Integração contínua
- responsibilities.cjs
- Controles planetários
- Shaders planetários
- planets/globe.js
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- ref_node_assert
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- domain/planets/climate.js
- validateNumber
- shader-giants.js
- degreesToRadians
- standalone.cjs
- Publicação do simulador
- simulation.d.ts
- Interface de civilizações
- createImpactReportController
- stellar-binary.cjs
- Choque de nuvens
- browser.cjs
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- createComparisonController
- black-hole-browser.cjs
- createProjectionController
- shader-merging-surfaces.js
- Sucessão ecológica
- galaxy/galaxy-renderer.js
- Início de impactos
- conservation.cjs
- assert
- Evolução prolongada
- reading
- mapVector
- Iluminação na GPU
- Comparação de trajetórias
- stars/accretion.js
- star-layer.js
- app/stellar-energy.js
- shader-impact-plume.js
- shader-composite.js
- Inicialização e estilos
- createClockController
- units.js
- diagnostics.cjs
- Verificação gráfica
- Configuração Prettier
- sys
- Geração com GLES
- Tipos do navegador
- Script de execução
- Recursos da GPU
- Validação gráfica
- genesis.cjs
- stellar-lab.js
- earth-clouds.cjs
- gpu-aftermath.cjs
- million-years.cjs
- createSessionController
- test-planet-evolution.py
- app/app.js
- checkStellarEncounters
- galaxy/coordinates.js
- repeated-meteors.cjs
- effects
- assert
- copy
- degreesToRadians
- build-pages.cjs
- preview-genesis.cjs
- checkArrivals
- application/comparison.js
- checkLaunch
- clamp
- createCompactBodyPainter
- shader-small-bodies.js
- capture
- kilonova-browser.cjs
- stellarPair
- ref_node_vm
- loadSurface
- aftermath.js
- shader-contact-plume.js
- GalacticStarLayer

## God Nodes (most connected - your core abstractions)
1. `ease01()` - 49 edges
2. `getPlanetRenderer()` - 49 edges
3. `KM_PER_AU` - 47 edges
4. `PlanetRenderer` - 46 edges
5. `startApplication()` - 41 edges
6. `renderGlobe()` - 41 edges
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
- `checkLaunch()` --calls--> `predictEncounter()`  [EXTRACTED]
  tests/stellar-encounters.cjs → src/domain/stars/encounter.js
- `systemOf()` --calls--> `stellarSystem()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/domain/stars/stellar-pair.js

## Import Cycles
- None detected.

## Communities (150 total, 17 thin omitted)

### Community 0 - "Clima e expansão interestelar"
Cohesion: 0.17
Nodes (29): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameAdvance(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure() (+21 more)

### Community 1 - "KM_PER_AU"
Cohesion: 0.15
Nodes (26): G, KM_PER_AU, diskMotion(), evolve(), nextConjunction(), validateBody(), collisions, contact() (+18 more)

### Community 2 - "stars/kilonova.js"
Cohesion: 0.42
Nodes (8): kilonovaBalance(), referenceEjecta, neutronContact(), neutronKind(), neutronMassLimit, neutronRemnant(), predictKilonova(), remnantBalance()

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (47): airBody, airEffect, airEvent, airSim, airView, atlasContext, canvas, closeView (+39 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.23
Nodes (9): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+1 more)

### Community 5 - "laboratory/lab-ui.js"
Cohesion: 0.09
Nodes (20): createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createExperimentsController(), setSphereDose(), sphereHint(), spherePreview() (+12 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.05
Nodes (38): assert, env, first, free, fs, initial, key(), larger (+30 more)

### Community 8 - "getPlanetRenderer"
Cohesion: 0.26
Nodes (13): breakupDays(), createGlobeControls(), getPlanetRenderer(), createObservatoryController(), drawCometEnvelope(), observatoryFrame(), observeSite(), openObservatory() (+5 more)

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.15
Nodes (45): getCollisions(), condensationAngles, condensationOffset(), condensationShares, debrisAccretion(), debrisFlight(), debrisGrain(), debrisStructure() (+37 more)

### Community 11 - "Testes do renderizador"
Cohesion: 0.05
Nodes (33): assert, calls, canvas, constants, contextEvents, crop, crops, deformed (+25 more)

### Community 12 - "Teste visual de detritos"
Cohesion: 0.06
Nodes (28): accreting, assert, body, cold, contacts, context, crust, datedImpact (+20 more)

### Community 13 - "Configuração do projeto"
Cohesion: 0.07
Nodes (34): devDependencies, eslint@10.17.0, globals@17.15.1, knip@6.57.0, playwright-core@1.66.1, prettier@3.10.3, rollup@4.71.1, sharp@^0.35.6 (+26 more)

### Community 14 - "Testes interestelares"
Cohesion: 0.06
Nodes (29): assert, c, colony, combined, completed, copy, ctx, destination (+21 more)

### Community 15 - "GalaxyRenderer"
Cohesion: 0.13
Nodes (11): createCamera(), createProjection(), focus(), orbit(), overview(), pan(), releaseFocus(), updateCamera() (+3 more)

### Community 16 - "ease"
Cohesion: 0.05
Nodes (83): blueComponent, kilonovaPower(), kilonovaScale(), redComponent, neutronOrbit(), neutronRadiusKm, contactClipSeconds, drawStellarComponent() (+75 more)

### Community 17 - "Corpos e rótulos"
Cohesion: 0.04
Nodes (44): afterRepeat, assert, beforeLoad, changed, closePlanet, cold, companion, context (+36 more)

### Community 18 - "Testes de detritos"
Cohesion: 0.07
Nodes (27): arc(), assert, bad, before, cloud, context, disk, earth (+19 more)

### Community 19 - "getPlanetRenderer"
Cohesion: 0.23
Nodes (15): projectedBodyRadius(), separateStellarMarkers(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels(), drawComet() (+7 more)

### Community 20 - "modules.cjs"
Cohesion: 0.13
Nodes (14): allowed, assert, bodies, circle, first, fs, lab, orbitalState (+6 more)

### Community 21 - "application/simulation.js"
Cohesion: 0.28
Nodes (14): launchDemoImpact(), applyStellarExperiment(), createStellarBinary(), directBinaryImpact(), undoStellarExperiment(), explodeStar(), launchAtStar(), mergeNeutronStars() (+6 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.05
Nodes (12): blendView(), debrisDustSprite(), drawDebrisStreams(), loadEarthPixels(), hasActiveEffects(), sceneImpacts(), drawInfrastructure(), drawOrbitalMirrors() (+4 more)

### Community 23 - "Pesquisa no laboratório"
Cohesion: 0.09
Nodes (24): act(), assert, baseline, body(), cold, context, deliverMarsCO2(), E (+16 more)

### Community 24 - "Regiões do céu"
Cohesion: 0.13
Nodes (20): bakeSky(), bakeSpiral(), drawBackdrop(), drawDistantGalaxies(), drawStarfield(), prepareSky(), localSky, skyProfile() (+12 more)

### Community 25 - "Testes de colisões"
Cohesion: 0.08
Nodes (20): afterContact, assert, body(), distanceAtLaunch, earth, env, fs, grazing (+12 more)

### Community 26 - "Tempo compartilhado"
Cohesion: 0.08
Nodes (21): assert, circular, E, emptySaved, env, escape, fs, futureDate (+13 more)

### Community 27 - "Testes estelares"
Cohesion: 0.06
Nodes (29): assert, beforeShot, collision, created, earth(), env, expanded, extra (+21 more)

### Community 28 - "kilonova.cjs"
Cohesion: 0.05
Nodes (43): arrivals, assert, before, binary, changed, circular, coarse, contact (+35 more)

### Community 29 - "Catálogo galáctico"
Cohesion: 0.22
Nodes (18): getExoplanets(), getGalaxyRenderer(), getInitial(), galaxyNameOrder, indexCatalog(), normalize(), searchCatalog(), createGalaxyController() (+10 more)

### Community 30 - "webgl.js"
Cohesion: 0.12
Nodes (21): getPlanetAssets(), beginImpactSurface(), createImpactTarget(), profiles, surfaceAliases, finishGlobeProgram(), GlobeLinkError, hasTerrainMaps() (+13 more)

### Community 31 - "Testes de rotação"
Cohesion: 0.08
Nodes (21): assert, before, birth, calls, canvas, century, earth, engine (+13 more)

### Community 32 - "Motor local"
Cohesion: 0.09
Nodes (22): assert, bad, badOrbit, before, catalogue, counts, earth, energy (+14 more)

### Community 33 - "benchmark.cjs"
Cohesion: 0.18
Nodes (6): assert, { chromium }, fs, measure(), os, { pathToFileURL }

### Community 34 - "Cinema de impactos"
Cohesion: 0.07
Nodes (31): airTarget, assert, behindLimb, commands, contact, earth, effect, entryEvent (+23 more)

### Community 35 - "black-hole-cinema.js"
Cohesion: 0.31
Nodes (11): ringExtent(), drawBlackHoleEncounter(), drawCollapse(), drawFallback(), drawHole(), drawLimit(), drawMatter(), drawStream() (+3 more)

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

### Community 40 - "planet-textures.cjs"
Cohesion: 0.08
Nodes (32): decodeEarth(), assert, crypto, env, fs, manifest, renderer, rgb (+24 more)

### Community 41 - "impact-overlay.js"
Cohesion: 0.21
Nodes (22): contactView(), drawContactSpray(), spheroidDepth(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain(), ejectaGravity(), ejectaLanding() (+14 more)

### Community 42 - "ref_node_path"
Cohesion: 0.05
Nodes (33): buildOffline(), path, buildBrowserSources(), compile(), entries, fs, path, { rollup } (+25 more)

### Community 43 - "Testes da dinâmica galáctica"
Cohesion: 0.11
Nodes (16): a, assert, b, disk, env, frequencies, fs, initial (+8 more)

### Community 44 - "Oceano de magma"
Cohesion: 0.11
Nodes (16): a, assert, b, bad, earth, env, fs, gas (+8 more)

### Community 45 - "História planetária"
Cohesion: 0.11
Nodes (16): after, assert, b, bad, baseline, before, E, env (+8 more)

### Community 46 - "impact-encounter.js"
Cohesion: 0.24
Nodes (11): copy(), normal, simulateEncounter(), tangent, approachFrame(), response(), create(), paint() (+3 more)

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

### Community 56 - "meteors.js"
Cohesion: 0.26
Nodes (10): entryAtmosphere(), drawMeteorHead(), drawPlasmaWake(), entryStrength(), incomingStrength(), plasmaCloud(), plasmaProfile(), projectileMix() (+2 more)

### Community 57 - "Geração de superfícies"
Cohesion: 0.13
Nodes (13): canvas, crypto, env, fs, gl, initial, names, path (+5 more)

### Community 58 - "Integração contínua"
Cohesion: 0.14
Nodes (13): runs-on, steps, jobs, check, name, on, permissions, contents (+5 more)

### Community 59 - "responsibilities.cjs"
Cohesion: 0.11
Nodes (17): drawGalaxyLabels(), assert, calls, checkProjection(), clip, context, diskClips, encounter (+9 more)

### Community 62 - "planets/globe.js"
Cohesion: 0.21
Nodes (19): getLab(), getLabProfiles(), civilizationAppearance(), surfaceClimate(), surfaceFlood(), contactBounds(), giantSolidEjecta(), globeExtent() (+11 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.14
Nodes (12): assert, context, film, from, fs, millennium, originals, playback (+4 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (5): FixtureTest, locations(), ProjectTest, query(), snapshot()

### Community 66 - "ref_node_assert"
Cohesion: 0.25
Nodes (7): assert, checkAccretion(), fs, [mode, file], assert, checkMultipleStars(), checkStellarBinary()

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
Cohesion: 0.21
Nodes (27): SECONDS_PER_DAY, absorbedFlux(), analyse(), analyseGiant(), co2Inventory(), meltFraction(), relaxTemperature(), rockEnthalpy() (+19 more)

### Community 71 - "validateNumber"
Cohesion: 0.27
Nodes (17): addBody(), isHexColor(), validateNumber(), validateSimulationSpeed(), validateVector(), stellarProgress(), brownDwarfMass(), activities (+9 more)

### Community 72 - "shader-giants.js"
Cohesion: 0.15
Nodes (12): EARTH_RADIUS_KM, giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL] (+4 more)

### Community 73 - "degreesToRadians"
Cohesion: 0.36
Nodes (9): auPerDayToKmPerSecond(), degreesToRadians(), getComets(), createCreationController(), choosePreset(), moonDefaults(), orbitPreviewPoint(), updateFriendlyOrbit() (+1 more)

### Community 74 - "standalone.cjs"
Cohesion: 0.08
Nodes (32): loadTextureDetail(), asciiPairs, decodePortableImage(), digit(), extraPairs, assert, checkPortable(), checkTextureBlocks() (+24 more)

### Community 75 - "Publicação do simulador"
Cohesion: 0.05
Nodes (40): afterFeeding, approaching, assert, bare, base, binary, center(), contact (+32 more)

### Community 76 - "simulation.d.ts"
Cohesion: 0.07
Nodes (41): AddBody, BodyInput, CommandData, Evolve, LabAction, NumericInput, ScreenCommand, ScreenOptions (+33 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.39
Nodes (10): getInterstellar(), getStarCatalog(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization() (+2 more)

### Community 78 - "createImpactReportController"
Cohesion: 0.32
Nodes (10): radiansToDegrees(), createImpactReportController(), changeTable(), focusImpact(), impactInventory(), phaseOf(), recentSites(), selectedSite() (+2 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.07
Nodes (31): assert, center, collision, context, copy(), created, ellipse, event (+23 more)

### Community 80 - "Choque de nuvens"
Cohesion: 0.18
Nodes (10): assert, coast, env, fs, point, pushed, renderer, source (+2 more)

### Community 81 - "browser.cjs"
Cohesion: 0.18
Nodes (19): assert, checkEdition(), launchEarth(), checkFirstImpact(), checkStellarCamera(), checkSupernovaLight(), pixels(), sample() (+11 more)

### Community 82 - "Alvos de meteoros"
Cohesion: 0.18
Nodes (9): assert, before, cases, earth, engine, env, fs, surfaceEntry (+1 more)

### Community 83 - "Projetos espaciais"
Cohesion: 0.18
Nodes (9): assert, b, bad, c, ctx, fs, power, sim (+1 more)

### Community 84 - "Composição de projéteis"
Cohesion: 0.20
Nodes (7): action, assert, c, fs, projectile, sim, vm

### Community 85 - "createComparisonController"
Cohesion: 0.31
Nodes (7): createOrbitComparison(), createComparisonController(), receiveOrbitComparison(), startOrbitComparison(), stopOrbitComparison(), updateComparisonReadout(), updateImpactHistory()

### Community 86 - "black-hole-browser.cjs"
Cohesion: 0.44
Nodes (8): assert, checkCollapse(), checkEncounter(), checkMobileBlackHole(), { pathToFileURL }, primary(), sampleLight(), waitForResult()

### Community 87 - "createProjectionController"
Cohesion: 0.22
Nodes (6): createProjectionController(), background(), drawSphere(), line(), project(), trailWindowDays()

### Community 88 - "shader-merging-surfaces.js"
Cohesion: 0.40
Nodes (4): plateFault() [GLSL], mergingWorld() [GLSL], exposedImpactMaterial() [GLSL], giantSlabs() [GLSL]

### Community 89 - "Sucessão ecológica"
Cohesion: 0.20
Nodes (8): assert, b, c, ctx, fs, saved, sim, vm

### Community 90 - "galaxy/galaxy-renderer.js"
Cohesion: 0.29
Nodes (12): rotationRate(), armStrength(), generateStars(), modelPosition(), orbitConstants, orbitFrequencies(), SPIRAL_MODEL, spiralPhase() (+4 more)

### Community 91 - "Início de impactos"
Cohesion: 0.20
Nodes (6): assert, code, earth, environment(), fs, vm

### Community 92 - "conservation.cjs"
Cohesion: 0.22
Nodes (7): assert, before, initialEnergy, merger, near(), orbit, simulate()

### Community 93 - "assert"
Cohesion: 0.07
Nodes (27): ringlets() [GLSL], saturnRings() [GLSL], atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL] (+19 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.14
Nodes (38): ensure(), flux(), giant(), supported(), breaksMoon(), disperseRings(), hasRings(), startExposure() (+30 more)

### Community 95 - "reading"
Cohesion: 0.29
Nodes (6): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL]

### Community 96 - "mapVector"
Cohesion: 0.28
Nodes (17): updateCatalog(), launchCollision(), releaseMoons(), cross(), dot(), mapVector(), advanceEllipse(), advanceHyperbola() (+9 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.20
Nodes (22): advanceBase(), basePower(), build(), conquer(), fresh(), launch(), launchOrigin(), luminosity() (+14 more)

### Community 99 - "stars/accretion.js"
Cohesion: 0.24
Nodes (14): encounterBlackHole(), finishPassage(), accretingRemnant(), accretionAt(), advanceAccretion(), combinedSupply(), massTransfer(), schwarzschildKm() (+6 more)

### Community 100 - "star-layer.js"
Cohesion: 0.10
Nodes (17): createAccretionPass(), orbit() [GLSL], gas() [GLSL], main() [GLSL], main() [GLSL], CENTRAL_BLACK_HOLE, diskShell(), main() [GLSL] (+9 more)

### Community 101 - "app/stellar-energy.js"
Cohesion: 0.15
Nodes (20): events, item(), labels, population, setupStellarEffects(), showFronts(), showHistory(), showWorld() (+12 more)

### Community 102 - "shader-impact-plume.js"
Cohesion: 0.40
Nodes (4): impactVolume() [GLSL], plumeDensity() [GLSL], surfaceWorld() [GLSL], toView() [GLSL]

### Community 103 - "shader-composite.js"
Cohesion: 0.33
Nodes (5): composeImpact() [GLSL], addGrazingEmission() [GLSL], grazingEmission() [GLSL], giantRingDensity() [GLSL], composeSurface() [GLSL]

### Community 104 - "Inicialização e estilos"
Cohesion: 0.43
Nodes (5): loadingDialog, loadPlanetTextures(), runGameScripts(), startGame(), unpackScript()

### Community 105 - "createClockController"
Cohesion: 0.42
Nodes (7): createLocalSimulation(), createTimePlayback(), getTimeWorker(), createClockController(), adaptiveSpeedLimit(), advanceTimeInWorker(), updateAdaptiveTime()

### Community 106 - "units.js"
Cohesion: 0.14
Nodes (32): advanceStellarOrbits(), advanceYearSteps(), jumpOrbits(), orbitKey(), primaryBody(), auPerDayToMetersPerSecond(), GRAVITATIONAL_CONSTANT_SI, kmPerSecondToAuPerDay() (+24 more)

### Community 107 - "diagnostics.cjs"
Cohesion: 0.31
Nodes (8): run(), assert, baseline, candidate, assert, compare(), median(), summarize()

### Community 108 - "Verificação gráfica"
Cohesion: 0.21
Nodes (19): DAYS_PER_JULIAN_YEAR, gameValidate(), projectileComposition(), clone(), finite(), MAX_COOLING_DAYS, MIN_COOLING_DAYS, maxStellarEvents (+11 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 114 - "Recursos da GPU"
Cohesion: 0.17
Nodes (11): arc(), channels(), createTimePlayback(), mix(), assert, ejecta, flux, near() (+3 more)

### Community 118 - "genesis.cjs"
Cohesion: 0.18
Nodes (8): assert, before, contact, elements, env, fs, shards, vm

### Community 119 - "stellar-lab.js"
Cohesion: 0.05
Nodes (85): EARTH_MASS_IN_SOLAR_MASSES, agingTrackPoint(), predictAging(), predictExperiment(), stellarValues(), availableCompanionName(), headOnApproach(), predictSupernova() (+77 more)

### Community 120 - "earth-clouds.cjs"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 121 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 122 - "million-years.cjs"
Cohesion: 0.25
Nodes (6): assert, ctx, fs, result, sim, vm

### Community 123 - "createSessionController"
Cohesion: 0.42
Nodes (9): createSessionController(), body(), controls(), defaults(), experiment(), formatNumber(), open(), pickMode() (+1 more)

### Community 125 - "app/app.js"
Cohesion: 0.13
Nodes (21): MILLISECONDS_PER_DAY, isKilonovaContact(), application, createGalaxyRenderer(), createGenesis(), createLab(), createPlanetRenderer(), startApplication() (+13 more)

### Community 126 - "checkStellarEncounters"
Cohesion: 0.31
Nodes (4): assert, checkStellarEncounters(), sampleMerger(), samplePreviewNames()

### Community 127 - "galaxy/coordinates.js"
Cohesion: 0.38
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, stellarColor(), makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 128 - "repeated-meteors.cjs"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "degreesToRadians"
Cohesion: 0.18
Nodes (24): homeView(), pickSurface(), spinVector(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), tiltVector(), viewMatrix() (+16 more)

### Community 133 - "build-pages.cjs"
Cohesion: 0.17
Nodes (8): fs, html, { maps }, path, preload, scripts, source, textures

### Community 134 - "preview-genesis.cjs"
Cohesion: 0.22
Nodes (7): assert, frames, fs, path, { pathToFileURL }, replayOnly, root

### Community 135 - "checkArrivals"
Cohesion: 0.43
Nodes (7): assert, checkArrivals(), effects(), event(), focus(), sampleRings(), count()

### Community 137 - "checkLaunch"
Cohesion: 0.39
Nodes (9): assert, central(), checkLaunch(), checkRestore(), clock(), copy(), near(), reopen() (+1 more)

### Community 138 - "clamp"
Cohesion: 0.80
Nodes (5): drawBlackHole(), drawCanvasDisk(), clamp(), randomSeed(), smooth()

### Community 139 - "createCompactBodyPainter"
Cohesion: 0.36
Nodes (7): drawBlackHoleLight(), drawDisk(), lensedSky(), silhouette(), createCompactBodyPainter(), compactGlow(), drawCompactBody()

### Community 141 - "capture"
Cohesion: 0.40
Nodes (5): assert, bodyTexture(), capture(), captureStars(), checkStars()

### Community 142 - "kilonova-browser.cjs"
Cohesion: 0.60
Nodes (3): assert, checkKilonova(), sampleLight()

### Community 144 - "stellarPair"
Cohesion: 0.67
Nodes (3): binaryMembers(), stellarPair(), pairOf()

### Community 145 - "ref_node_vm"
Cohesion: 0.07
Nodes (17): assert, env, fs, names, vm, assert, env, fs (+9 more)

### Community 147 - "aftermath.js"
Cohesion: 0.50
Nodes (3): stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 148 - "shader-contact-plume.js"
Cohesion: 0.50
Nodes (3): contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

## Knowledge Gaps
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `KM_PER_AU` connect `KM_PER_AU` to `Clima e expansão interestelar`, `laboratory/lab-ui.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `ease`, `getPlanetRenderer`, `application/simulation.js`, `kilonova.cjs`, `black-hole-cinema.js`, `Lançamento estelar`, `impact-overlay.js`, `impact-encounter.js`, `meteors.js`, `planets/globe.js`, `validateNumber`, `Publicação do simulador`, `stellar-binary.cjs`, `Evolução prolongada`, `mapVector`, `stars/accretion.js`, `units.js`, `stellar-lab.js`, `app/app.js`, `degreesToRadians`, `application/comparison.js`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Should `KM_PER_AU` be split into smaller, more focused modules?**
  _Cohesion score 0.14564564564564564 - nodes in this community are weakly interconnected._
- **Why does `PlanetRenderer` connect `Perfis climáticos` to `Projeção de impactos`, `webgl.js`, `meteors.js`, `simulation.d.ts`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.04081632653061224 - nodes in this community are weakly interconnected._
- **Why does `getPlanetRenderer()` connect `getPlanetRenderer` to `laboratory/lab-ui.js`, `GalaxyRenderer`, `ease`, `getPlanetRenderer`, `black-hole-cinema.js`, `impact-encounter.js`, `planets/globe.js`, `createImpactReportController`, `createProjectionController`, `galaxy/galaxy-renderer.js`, `app/stellar-energy.js`, `createClockController`, `stellar-lab.js`, `createSessionController`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08907563025210084 - nodes in this community are weakly interconnected._
- **Should `Testes da galáxia` be split into smaller, more focused modules?**
  _Cohesion score 0.047619047619047616 - nodes in this community are weakly interconnected._