# Graph Report - simulacao  (2027-01-01)

## Corpus Check
- 324 files · ~286,009 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3122 nodes · 7328 edges · 160 communities (137 shown, 23 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 207 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `06a85715`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app/app.js
- stellar-launch.js
- modules.cjs
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- fusion.js
- stellar-encounters.cjs
- Projeção de impactos
- Testes do renderizador
- Teste visual de detritos
- Configuração do projeto
- Testes interestelares
- GalaxyRenderer
- createGenesis
- Corpos e rótulos
- Testes de detritos
- getPlanetRenderer
- app/kilonova.js
- globe-controls.cjs
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- Catálogo galáctico
- services.js
- Testes de rotação
- Motor local
- benchmark.cjs
- Cinema de impactos
- createImpactReportController
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- planet-textures.cjs
- ref_node_vm
- build-pages.cjs
- Testes da dinâmica galáctica
- Oceano de magma
- História planetária
- services.js
- Módulos e estado
- Equilíbrio da simulação
- Comparação de impactos
- Laboratório planetário
- stellar-multiple.cjs
- Simulação de civilizações
- Consequências de colisões
- Cenários sem Sol
- Configuração TypeScript
- stellar-lab.js
- kilonova-light.js
- deploy
- responsibilities.cjs
- Controles planetários
- Shaders planetários
- meteors.js
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- portable-maps.cjs
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- planets/lab.js
- application/simulation.js
- shader-giants.js
- bake-surfaces.cjs
- standalone.cjs
- Publicação do simulador
- collisions/collisions.js
- Interface de civilizações
- app/scene.js
- stellar-binary.cjs
- simulation.d.ts
- browser.cjs
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- surface-maps.cjs
- conservation.cjs
- commands.d.ts
- shader-merging-surfaces.js
- Sucessão ecológica
- galaxy/galaxy-renderer.js
- Início de impactos
- degreesToRadians
- assert
- Evolução prolongada
- stellar-pair.js
- modules.cjs
- Iluminação na GPU
- Comparação de trajetórias
- numeric-controls.cjs
- star-layer.js
- app/stellar-energy.js
- shader-impact-plume.js
- shader-composite.js
- Inicialização e estilos
- ease
- units.js
- domain/planets/impacts.js
- Verificação gráfica
- Configuração Prettier
- sys
- Geração com GLES
- Tipos do navegador
- Script de execução
- units.cjs
- Validação gráfica
- createProjectionController
- cloud-shock.cjs
- earth-clouds.cjs
- gpu-aftermath.cjs
- million-years.cjs
- numeric-controls.js
- test-planet-evolution.py
- domain/planets/climate.js
- repeated-meteors.cjs
- galaxy/coordinates.js
- stellar-merger.js
- effects
- assert
- copy
- planets/planet-renderer.js
- genesis.cjs
- preview-debris.cjs
- createCompactBodyPainter
- application/comparison.js
- checkLaunch
- worldToSurface
- kilonova-orbit.js
- shader-small-bodies.js
- checkStellarEncounters
- supernova-gas.js
- checkArrivals
- ref_node_vm
- preview-fracture.cjs
- aftermath.js
- shader-contact-plume.js
- GalacticStarLayer
- ref_node_fs
- capture
- assert
- clamp
- inventory
- frame
- isolatedPair
- collisions/inputs.js
- collisions/history.js
- loadSurface

## God Nodes (most connected - your core abstractions)
1. `KM_PER_AU` - 50 edges
2. `ease01()` - 49 edges
3. `PlanetRenderer` - 46 edges
4. `getPlanetRenderer()` - 46 edges
5. `renderGlobe()` - 42 edges
6. `startApplication()` - 42 edges
7. `setupStellarBinary()` - 40 edges
8. `randomImpact()` - 40 edges
9. `G` - 39 edges
10. `setupStellarLab()` - 36 edges

## Surprising Connections (you probably didn't know these)
- `decodeEarth()` --calls--> `decode()`  [EXTRACTED]
  tests/gpu-render.cjs → tools/png.cjs
- `angularMomentum()` --calls--> `cross()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/core/math/vectors.js
- `simulation()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/responsibilities.cjs → src/application/simulation.js
- `simulate()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/conservation.cjs → src/application/simulation.js
- `loadSurface()` --calls--> `decode()`  [EXTRACTED]
  tests/gpu-render.cjs → tools/png.cjs

## Import Cycles
- None detected.

## Communities (160 total, 23 thin omitted)

### Community 0 - "app/app.js"
Cohesion: 0.08
Nodes (38): MILLISECONDS_PER_DAY, isKilonovaContact(), application, createGalaxyRenderer(), createGenesis(), createLab(), createLocalSimulation(), createOrbitComparison() (+30 more)

### Community 1 - "stellar-launch.js"
Cohesion: 0.16
Nodes (21): availableCompanionName(), predictSupernova(), getBinaryProfiles(), circle(), contactFraction, drawEncounter(), encounterSeconds, plasma() (+13 more)

### Community 2 - "modules.cjs"
Cohesion: 0.13
Nodes (14): allowed, assert, bodies, circle, first, fs, lab, orbitalState (+6 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (48): airBody, airEffect, airEvent, airSim, airView, atlasContext, canvas, closeView (+40 more)

### Community 4 - "Evolução visual automatizada"
Cohesion: 0.23
Nodes (9): complete(), copy_renderer(), object_schema(), render(), renderer_files(), run(), save(), session() (+1 more)

### Community 5 - "laboratory/lab-ui.js"
Cohesion: 0.08
Nodes (29): createCollisionControlsController(), launchWorld(), updateCollision(), createDashboardController(), createExperimentsController(), setSphereDose(), sphereHint(), spherePreview() (+21 more)

### Community 6 - "Testes da galáxia"
Cohesion: 0.05
Nodes (41): afterRelease, afterSwitch, assert, beforeRelease, cached, cachedContext, calls, center (+33 more)

### Community 7 - "Controles do globo"
Cohesion: 0.09
Nodes (21): assert, b, crater, damage(), earth(), effect, end, engine (+13 more)

### Community 8 - "fusion.js"
Cohesion: 0.18
Nodes (19): LIGHT_KM_PER_SECOND, captureInOrbit(), fuse(), grazingContact(), separateWorlds(), bodyRecord(), contactMaterial(), encounterLimits() (+11 more)

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.15
Nodes (41): EARTH_RADIUS_KM, getCollisions(), condensationAngles, condensationOffset(), condensationShares, debrisAccretion(), debrisFlight(), debrisGrain() (+33 more)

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

### Community 16 - "createGenesis"
Cohesion: 0.18
Nodes (20): contactClipSeconds, createGenesis(), cameraMode(), close(), fail(), openCinema(), rate(), render() (+12 more)

### Community 17 - "Corpos e rótulos"
Cohesion: 0.04
Nodes (44): afterRepeat, assert, beforeLoad, changed, closePlanet, cold, companion, context (+36 more)

### Community 18 - "Testes de detritos"
Cohesion: 0.07
Nodes (27): arc(), assert, bad, before, cloud, context, disk, earth (+19 more)

### Community 19 - "getPlanetRenderer"
Cohesion: 0.18
Nodes (18): streamOrbit(), projectedBodyRadius(), separateStellarMarkers(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels() (+10 more)

### Community 20 - "app/kilonova.js"
Cohesion: 0.25
Nodes (20): kilonovaPower(), kilonovaScale(), neutronOrbit(), ageText(), describeFrame(), afterglowFrame(), kilonovaContact, kilonovaDuration (+12 more)

### Community 21 - "globe-controls.cjs"
Cohesion: 0.11
Nodes (16): assert, env, first, free, fs, initial, larger, marker (+8 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.07
Nodes (3): drawDebrisStreams(), loadEarthPixels(), PlanetRenderer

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
Nodes (34): createStellarPlayer(), close(), play(), returnToLab(), showActions(), assert, beforeShot, collision (+26 more)

### Community 28 - "kilonova.cjs"
Cohesion: 0.05
Nodes (43): arrivals, assert, before, binary, changed, circular, coarse, contact (+35 more)

### Community 29 - "Catálogo galáctico"
Cohesion: 0.22
Nodes (18): getExoplanets(), getGalaxyRenderer(), getInitial(), galaxyNameOrder, indexCatalog(), normalize(), searchCatalog(), createGalaxyController() (+10 more)

### Community 30 - "services.js"
Cohesion: 0.10
Nodes (34): loadTextureDetail(), getPlanetAssets(), contactBounds(), ejectaSlabs(), copyGlobe(), globeExtent(), globeResolution(), renderGlobe() (+26 more)

### Community 31 - "Testes de rotação"
Cohesion: 0.08
Nodes (21): assert, before, birth, calls, canvas, century, earth, engine (+13 more)

### Community 32 - "Motor local"
Cohesion: 0.09
Nodes (22): assert, bad, badOrbit, before, catalogue, counts, earth, energy (+14 more)

### Community 33 - "benchmark.cjs"
Cohesion: 0.08
Nodes (21): assert, { chromium }, fs, measure(), os, { pathToFileURL }, run(), assert (+13 more)

### Community 34 - "Cinema de impactos"
Cohesion: 0.07
Nodes (31): airTarget, assert, behindLimb, commands, contact, earth, effect, entryEvent (+23 more)

### Community 35 - "createImpactReportController"
Cohesion: 0.18
Nodes (17): radiansToDegrees(), getComets(), createCreationController(), choosePreset(), moonDefaults(), orbitPreviewPoint(), updateFriendlyOrbit(), updateReplacement() (+9 more)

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
Cohesion: 0.14
Nodes (19): asImage(), buildPlanetTextures(), fs, overviewMap(), path, staticDir, assert, decode() (+11 more)

### Community 41 - "ref_node_vm"
Cohesion: 0.11
Nodes (14): buildOffline(), path, buildBrowserSources(), compile(), entries, fs, path, { rollup } (+6 more)

### Community 42 - "build-pages.cjs"
Cohesion: 0.17
Nodes (8): fs, html, { maps }, path, preload, scripts, source, textures

### Community 43 - "Testes da dinâmica galáctica"
Cohesion: 0.11
Nodes (16): a, assert, b, disk, env, frequencies, fs, initial (+8 more)

### Community 44 - "Oceano de magma"
Cohesion: 0.11
Nodes (16): a, assert, b, bad, earth, env, fs, gas (+8 more)

### Community 45 - "História planetária"
Cohesion: 0.11
Nodes (16): after, assert, b, bad, baseline, before, E, env (+8 more)

### Community 46 - "services.js"
Cohesion: 0.19
Nodes (18): createGlobeControls(), getPlanetRenderer(), ringExtent(), createObservatoryController(), drawCometEnvelope(), observatoryFrame(), observeSite(), openObservatory() (+10 more)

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

### Community 56 - "stellar-lab.js"
Cohesion: 0.12
Nodes (41): accretingRemnant(), accretionAt(), advanceAccretion(), combinedSupply(), schwarzschildKm(), interpolate(), stellarAdjustments(), adjust() (+33 more)

### Community 57 - "kilonova-light.js"
Cohesion: 0.31
Nodes (9): blueComponent, redComponent, buildCloud(), cloudRenderer(), project(), deposit(), drawFilaments(), emissionTable() (+1 more)

### Community 58 - "deploy"
Cohesion: 0.07
Nodes (31): runs-on, steps, concurrency, environment, if, needs, permissions, runs-on (+23 more)

### Community 59 - "responsibilities.cjs"
Cohesion: 0.11
Nodes (17): drawGalaxyLabels(), assert, calls, checkProjection(), clip, context, diskClips, encounter (+9 more)

### Community 62 - "meteors.js"
Cohesion: 0.16
Nodes (27): entryAtmosphere(), getLabProfiles(), contactView(), drawContactSpray(), spheroidDepth(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain() (+19 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.12
Nodes (14): assert, context, end, film, from, fs, millennium, orbitFilm (+6 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (5): FixtureTest, locations(), ProjectTest, query(), snapshot()

### Community 66 - "portable-maps.cjs"
Cohesion: 0.24
Nodes (13): asciiPairs, decodePortableImage(), digit(), extraPairs, asciiDigit(), encodePortableImage(), textureFiles(), decodeMap() (+5 more)

### Community 67 - "Navegação da interface"
Cohesion: 0.35
Nodes (13): createNavigationController(), beginCameraTransition(), buildList(), enterSystem(), navigationSpeed(), normalizeSearch(), sceneOrigin(), selectBody() (+5 more)

### Community 68 - "Exoplanetas e órbitas"
Cohesion: 0.15
Nodes (12): assert, data, env, fs, invalid, jBody, jCopy, jSim (+4 more)

### Community 69 - "Estratégia galáctica"
Cohesion: 0.15
Nodes (11): assert, ctx, destinations, fs, loaded, saved, sim, snap (+3 more)

### Community 70 - "planets/lab.js"
Cohesion: 0.34
Nodes (14): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameAdvance(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure() (+6 more)

### Community 71 - "application/simulation.js"
Cohesion: 0.20
Nodes (26): addBody(), encounterBlackHole(), applyStellarExperiment(), createStellarBinary(), directBinaryImpact(), undoStellarExperiment(), explodeStar(), finishPassage() (+18 more)

### Community 72 - "shader-giants.js"
Cohesion: 0.17
Nodes (11): giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL], giantWeather() [GLSL] (+3 more)

### Community 73 - "bake-surfaces.cjs"
Cohesion: 0.13
Nodes (13): canvas, crypto, env, fs, gl, initial, names, path (+5 more)

### Community 74 - "standalone.cjs"
Cohesion: 0.15
Nodes (15): assert, checkPortable(), checkTextureBlocks(), files, forbidden, fs, initial, launcher (+7 more)

### Community 75 - "Publicação do simulador"
Cohesion: 0.03
Nodes (54): after, afterFeeding, approaching, bare, base, binary, broken, contact (+46 more)

### Community 76 - "collisions/collisions.js"
Cohesion: 0.26
Nodes (13): diskMotion(), evolve(), nextConjunction(), validateBody(), contact(), downrange(), heatAfterTide(), rocheDistance() (+5 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.39
Nodes (10): getInterstellar(), getStarCatalog(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization() (+2 more)

### Community 78 - "app/scene.js"
Cohesion: 0.27
Nodes (13): markBarycenter(), systemSpan(), feedingFrame(), createSceneController(), drawScene(), focusedWorld(), home(), zoom() (+5 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.05
Nodes (38): SOLAR_RADIUS_KM, aimed, assert, blackHole, center, collision, compactSystem, context (+30 more)

### Community 80 - "simulation.d.ts"
Cohesion: 0.11
Nodes (26): RendererOptions, Accretion, BlackHoleEncounter, CelestialBody, Civilization, CollisionEvent, ContactBody, Debris (+18 more)

### Community 81 - "browser.cjs"
Cohesion: 0.11
Nodes (33): assert, checkCollapse(), checkEncounter(), checkMobileBlackHole(), { pathToFileURL }, primary(), sampleLight(), waitForResult() (+25 more)

### Community 82 - "Alvos de meteoros"
Cohesion: 0.18
Nodes (9): assert, before, cases, earth, engine, env, fs, surfaceEntry (+1 more)

### Community 83 - "Projetos espaciais"
Cohesion: 0.18
Nodes (9): assert, b, bad, c, ctx, fs, power, sim (+1 more)

### Community 84 - "Composição de projéteis"
Cohesion: 0.20
Nodes (7): action, assert, c, fs, projectile, sim, vm

### Community 85 - "surface-maps.cjs"
Cohesion: 0.14
Nodes (11): assert, crypto, env, fs, manifest, renderer, rgb, rgba (+3 more)

### Community 86 - "conservation.cjs"
Cohesion: 0.22
Nodes (7): assert, before, initialEnergy, merger, near(), orbit, simulate()

### Community 87 - "commands.d.ts"
Cohesion: 0.14
Nodes (15): AddBody, BodyInput, CommandData, Evolve, LabAction, NumericInput, ScreenCommand, ScreenOptions (+7 more)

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

### Community 92 - "degreesToRadians"
Cohesion: 0.18
Nodes (19): launchCollision(), launchDemoImpact(), releaseMoons(), copy(), normal, simulateEncounter(), tangent, auPerDayToKmPerSecond() (+11 more)

### Community 93 - "assert"
Cohesion: 0.07
Nodes (27): ringlets() [GLSL], saturnRings() [GLSL], atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL] (+19 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.14
Nodes (36): METERS_PER_AU, SECONDS_PER_DAY, breaksMoon(), disperseRings(), hasRings(), startExposure(), startStellarEffects(), stellarReading() (+28 more)

### Community 95 - "stellar-pair.js"
Cohesion: 0.12
Nodes (37): binaryMembers(), checkMergerLimits(), companionNumber(), describePair(), describeSystem(), headOnApproach(), innerPerturbation(), attraction() (+29 more)

### Community 96 - "modules.cjs"
Cohesion: 0.23
Nodes (21): updateCatalog(), advanceStellarOrbits(), advanceYearSteps(), jumpOrbits(), orbitKey(), primaryBody(), cross(), dot() (+13 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.16
Nodes (25): inputs, advanceBase(), basePower(), build(), conquer(), fresh(), interstellar, launch() (+17 more)

### Community 99 - "numeric-controls.cjs"
Cohesion: 0.13
Nodes (11): key(), append(), assert, earth, events, fields, form, fs (+3 more)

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

### Community 105 - "ease"
Cohesion: 0.29
Nodes (15): createCompactBodyPainter(), compactGlow(), drawCompactBody(), createKilonovaEjecta(), createKilonovaPainter(), frameSize(), createSupernovaFrame(), drawCollapse() (+7 more)

### Community 106 - "units.js"
Cohesion: 0.22
Nodes (15): integrate(), accelerationsFor(), G, KM_PER_AU, drainDays, closestBinary(), advanceStellarFeeding(), feedingRate() (+7 more)

### Community 107 - "domain/planets/impacts.js"
Cohesion: 0.15
Nodes (35): analyse(), co2Inventory(), meltFraction(), rockEnthalpy(), rockTemperature(), settleCO2(), supported(), vaporDays() (+27 more)

### Community 108 - "Verificação gráfica"
Cohesion: 0.19
Nodes (20): GRAVITATIONAL_CONSTANT_SI, SOLAR_MASS_KG, STEFAN_BOLTZMANN_SI, gameValidate(), projectileComposition(), finite(), MAX_COOLING_DAYS, MIN_COOLING_DAYS (+12 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 114 - "units.cjs"
Cohesion: 0.16
Nodes (12): arc(), channels(), createTimePlayback(), mix(), DAYS_PER_JULIAN_YEAR, assert, ejecta, flux (+4 more)

### Community 118 - "createProjectionController"
Cohesion: 0.22
Nodes (6): createProjectionController(), background(), drawSphere(), line(), project(), trailWindowDays()

### Community 119 - "cloud-shock.cjs"
Cohesion: 0.18
Nodes (10): assert, coast, env, fs, point, pushed, renderer, source (+2 more)

### Community 120 - "earth-clouds.cjs"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 121 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 122 - "million-years.cjs"
Cohesion: 0.25
Nodes (6): assert, ctx, fs, result, sim, vm

### Community 123 - "numeric-controls.js"
Cohesion: 0.27
Nodes (11): adjustBodySize(), adjustComposition(), beginAdjustment(), binaryCurves, installNumericControls(), sync(), limits, linkedGroup() (+3 more)

### Community 125 - "domain/planets/climate.js"
Cohesion: 0.32
Nodes (13): absorbedFlux(), analyseGiant(), ensure(), flux(), formImpactMoon(), giant(), record(), relaxTemperature() (+5 more)

### Community 126 - "repeated-meteors.cjs"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 127 - "galaxy/coordinates.js"
Cohesion: 0.38
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, stellarColor(), makeCatalog(), EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 128 - "stellar-merger.js"
Cohesion: 0.39
Nodes (7): drawStellarComponent(), contactGlow(), drawCompanionEncounter(), drawName(), drawTrack(), encounterFrame(), plasmaBridge()

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "planets/planet-renderer.js"
Cohesion: 0.17
Nodes (21): getLab(), blendView(), civilizationAppearance(), homeView(), surfaceClimate(), surfaceFlood(), activeImpacts(), beginImpactFrame() (+13 more)

### Community 133 - "genesis.cjs"
Cohesion: 0.18
Nodes (8): assert, before, contact, elements, env, fs, shards, vm

### Community 134 - "preview-debris.cjs"
Cohesion: 0.22
Nodes (7): earth, env, fs, moon, sim, svg, vm

### Community 135 - "createCompactBodyPainter"
Cohesion: 0.21
Nodes (12): breakupDays(), collapseSeconds, drawCollapse(), drawMatter(), swirl(), drawBlackHoleLight(), drawDisk(), lensedSky() (+4 more)

### Community 137 - "checkLaunch"
Cohesion: 0.39
Nodes (9): assert, central(), checkLaunch(), checkRestore(), clock(), copy(), near(), reopen() (+1 more)

### Community 138 - "worldToSurface"
Cohesion: 0.13
Nodes (31): pickSurface(), rotateView(), spinVector(), surfaceCoordinates(), surfaceProjection(), surfaceToWorld(), tiltVector(), viewMatrix() (+23 more)

### Community 139 - "kilonova-orbit.js"
Cohesion: 0.39
Nodes (7): neutronRadiusKm, colors, drawNeutronOrbit(), drawOrbitLabel(), drawWake(), drawWaves(), waveTexture()

### Community 141 - "checkStellarEncounters"
Cohesion: 0.31
Nodes (4): assert, checkStellarEncounters(), sampleMerger(), samplePreviewNames()

### Community 142 - "supernova-gas.js"
Cohesion: 0.39
Nodes (6): createGasLayers(), prepare(), createNoise(), paintGasRows(), ridge(), turbulence()

### Community 144 - "checkArrivals"
Cohesion: 0.43
Nodes (7): assert, checkArrivals(), effects(), event(), focus(), sampleRings(), count()

### Community 145 - "ref_node_vm"
Cohesion: 0.07
Nodes (17): assert, env, fs, names, vm, assert, env, fs (+9 more)

### Community 146 - "preview-fracture.cjs"
Cohesion: 0.29
Nodes (6): entries, flowEntries, flowTiles, fs, path, tiles

### Community 147 - "aftermath.js"
Cohesion: 0.50
Nodes (3): stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 148 - "shader-contact-plume.js"
Cohesion: 0.50
Nodes (3): contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

### Community 150 - "ref_node_fs"
Cohesion: 0.10
Nodes (14): assert, checkAccretion(), fs, [mode, file], fs, path, entries, fs (+6 more)

### Community 151 - "capture"
Cohesion: 0.40
Nodes (5): assert, bodyTexture(), capture(), captureStars(), checkStars()

### Community 153 - "clamp"
Cohesion: 0.80
Nodes (5): drawBlackHole(), drawCanvasDisk(), clamp(), randomSeed(), smooth()

## Knowledge Gaps
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `KM_PER_AU` connect `units.js` to `app/app.js`, `stellar-launch.js`, `fusion.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `createGenesis`, `getPlanetRenderer`, `kilonova.cjs`, `Lançamento estelar`, `stellar-lab.js`, `meteors.js`, `application/simulation.js`, `Publicação do simulador`, `collisions/collisions.js`, `app/scene.js`, `stellar-binary.cjs`, `degreesToRadians`, `Evolução prolongada`, `stellar-pair.js`, `modules.cjs`, `domain/planets/impacts.js`, `numeric-controls.js`, `stellar-merger.js`, `planets/planet-renderer.js`, `application/comparison.js`, `worldToSurface`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `app/app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08235294117647059 - nodes in this community are weakly interconnected._
- **Why does `G` connect `units.js` to `app/app.js`, `modules.cjs`, `fusion.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Corpos e rótulos`, `getPlanetRenderer`, `kilonova.cjs`, `Lançamento estelar`, `stellar-multiple.cjs`, `stellar-lab.js`, `responsibilities.cjs`, `application/simulation.js`, `Publicação do simulador`, `collisions/collisions.js`, `stellar-binary.cjs`, `conservation.cjs`, `degreesToRadians`, `Evolução prolongada`, `stellar-pair.js`, `modules.cjs`, `units.cjs`, `galaxy/coordinates.js`, `worldToSurface`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `modules.cjs` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.04 - nodes in this community are weakly interconnected._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07751937984496124 - nodes in this community are weakly interconnected._
- **Should `Testes da galáxia` be split into smaller, more focused modules?**
  _Cohesion score 0.047619047619047616 - nodes in this community are weakly interconnected._