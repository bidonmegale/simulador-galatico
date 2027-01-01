# Graph Report - simulacao  (2027-01-01)

## Corpus Check
- 318 files · ~280,513 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3040 nodes · 7123 edges · 158 communities (142 shown, 16 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 201 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `94f60064`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app/app.js
- build-pages.cjs
- app/kilonova.js
- Testes de GPU
- Evolução visual automatizada
- laboratory/lab-ui.js
- Testes da galáxia
- Controles do globo
- stellar-launch.js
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
- stellar-merger.js
- application/simulation.js
- Perfis climáticos
- Pesquisa no laboratório
- Regiões do céu
- Testes de colisões
- Tempo compartilhado
- Testes estelares
- kilonova.cjs
- Catálogo galáctico
- planets/globe.js
- Testes de rotação
- Motor local
- benchmark.cjs
- Cinema de impactos
- drawStellarFrame
- Efeitos espaciais
- Interface terrestre
- Lançamento estelar
- Consequências visuais
- planet-textures.cjs
- meteors.js
- ref_node_path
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
- modules.cjs
- Geração de superfícies
- Integração contínua
- responsibilities.cjs
- Controles planetários
- Shaders planetários
- planets/globe.js
- Reprodução temporal
- Atlas de nuvens
- GPU e reprodução
- ease
- Navegação da interface
- Exoplanetas e órbitas
- Estratégia galáctica
- planets/lab.js
- model.js
- shader-giants.js
- stellar-lab.js
- standalone.cjs
- Publicação do simulador
- simulation.d.ts
- Interface de civilizações
- app/scene.js
- stellar-binary.cjs
- Choque de nuvens
- browser.cjs
- Alvos de meteoros
- Projetos espaciais
- Composição de projéteis
- browser-sources.cjs
- encounter.js
- kilonova-ejecta.js
- shader-merging-surfaces.js
- Sucessão ecológica
- galaxy/galaxy-renderer.js
- Início de impactos
- units.js
- assert
- Evolução prolongada
- reading
- mapVector
- Iluminação na GPU
- Comparação de trajetórias
- stellar-pair.js
- star-layer.js
- app/stellar-energy.js
- shader-impact-plume.js
- shader-composite.js
- Inicialização e estilos
- stellar-surface.js
- stars/accretion.js
- domain/planets/climate.js
- Verificação gráfica
- Configuração Prettier
- sys
- Geração com GLES
- Tipos do navegador
- Script de execução
- Recursos da GPU
- Validação gráfica
- genesis.cjs
- setupStellarBinary
- earth-clouds.cjs
- gpu-aftermath.cjs
- million-years.cjs
- portable-maps.cjs
- test-planet-evolution.py
- surface-maps.cjs
- services.js
- galaxy/coordinates.js
- repeated-meteors.cjs
- effects
- assert
- copy
- planets/planet-renderer.js
- diagnostics.cjs
- preview-genesis.cjs
- createCompactBodyPainter
- application/comparison.js
- checkLaunch
- earth-canvas.js
- createComparisonController
- shader-small-bodies.js
- createStellarPlayer
- black-hole-browser.cjs
- auPerDayToKmPerSecond
- ref_node_vm
- preview-debris.cjs
- aftermath.js
- shader-contact-plume.js
- supernova-gas.js
- GalacticStarLayer
- checkStellarEncounters
- comparison.cjs
- stellar-energy-browser.cjs
- checkArrivals
- capture
- loadSurface
- kilonova-browser.cjs

## God Nodes (most connected - your core abstractions)
1. `ease01()` - 49 edges
2. `KM_PER_AU` - 47 edges
3. `PlanetRenderer` - 46 edges
4. `getPlanetRenderer()` - 46 edges
5. `startApplication()` - 41 edges
6. `renderGlobe()` - 41 edges
7. `randomImpact()` - 40 edges
8. `setupStellarBinary()` - 36 edges
9. `setupStellarLab()` - 36 edges
10. `mapVector()` - 35 edges

## Surprising Connections (you probably didn't know these)
- `simulate()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/conservation.cjs → src/application/simulation.js
- `simulation()` --calls--> `createSimulation()`  [EXTRACTED]
  tests/responsibilities.cjs → src/application/simulation.js
- `angularMomentum()` --calls--> `cross()`  [EXTRACTED]
  tests/stellar-multiple.cjs → src/core/math/vectors.js
- `inventory()` --calls--> `accretionAt()`  [EXTRACTED]
  tests/black-hole.cjs → src/domain/stars/accretion.js
- `pairOf()` --calls--> `stellarPair()`  [EXTRACTED]
  tests/stellar-binary.cjs → src/domain/stars/stellar-pair.js

## Import Cycles
- None detected.

## Communities (158 total, 16 thin omitted)

### Community 0 - "app/app.js"
Cohesion: 0.09
Nodes (26): MILLISECONDS_PER_DAY, application, createGalaxyRenderer(), createGenesis(), createLab(), createPlanetRenderer(), startApplication(), formatSimulationDate() (+18 more)

### Community 1 - "build-pages.cjs"
Cohesion: 0.17
Nodes (8): fs, html, { maps }, path, preload, scripts, source, textures

### Community 2 - "app/kilonova.js"
Cohesion: 0.27
Nodes (19): kilonovaPower(), kilonovaScale(), neutronMassLimit, neutronOrbit(), ageText(), describeFrame(), afterglowFrame(), kilonovaFrame() (+11 more)

### Community 3 - "Testes de GPU"
Cohesion: 0.04
Nodes (47): airBody, airEffect, airEvent, airSim, airView, atlasContext, canvas, closeView (+39 more)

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
Cohesion: 0.05
Nodes (38): assert, env, first, free, fs, initial, key(), larger (+30 more)

### Community 8 - "stellar-launch.js"
Cohesion: 0.15
Nodes (18): availableCompanionName(), getBinaryProfiles(), chooseProfile(), initialize(), circle(), contactFraction, drawEncounter(), encounterSeconds (+10 more)

### Community 9 - "stellar-encounters.cjs"
Cohesion: 0.07
Nodes (28): beforePair, closeSystem, closeWorld, combined, compact, context, cool, dwarf (+20 more)

### Community 10 - "Projeção de impactos"
Cohesion: 0.20
Nodes (33): condensationAngles, condensationOffset(), condensationShares, debrisAccretion(), debrisFlight(), debrisGrain(), debrisStructure(), giantShard() (+25 more)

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
Cohesion: 0.23
Nodes (15): projectedBodyRadius(), separateStellarMarkers(), createBodiesController(), bodyDisplayPosition(), drawBodies(), drawBody(), drawBodyLabels(), drawComet() (+7 more)

### Community 20 - "stellar-merger.js"
Cohesion: 0.39
Nodes (7): drawStellarComponent(), contactGlow(), drawCompanionEncounter(), drawName(), drawTrack(), encounterFrame(), plasmaBridge()

### Community 21 - "application/simulation.js"
Cohesion: 0.26
Nodes (17): createStellarBinary(), directBinaryImpact(), undoStellarExperiment(), explodeStar(), launchAtStar(), mergeNeutronStars(), createSimulation(), advanceStellarOrbits() (+9 more)

### Community 22 - "Perfis climáticos"
Cohesion: 0.06
Nodes (4): drawDebrisStreams(), loadEarthPixels(), PlanetRenderer, projectileImage()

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
Cohesion: 0.21
Nodes (18): getExoplanets(), getGalaxyRenderer(), getInitial(), galaxyNameOrder, indexCatalog(), normalize(), searchCatalog(), createGalaxyController() (+10 more)

### Community 30 - "planets/globe.js"
Cohesion: 0.12
Nodes (25): loadTextureDetail(), getPlanetAssets(), beginImpactSurface(), bindImpactSurface(), createImpactTarget(), profiles, surfaceAliases, drawWarmupPixel() (+17 more)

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

### Community 35 - "drawStellarFrame"
Cohesion: 0.31
Nodes (8): breakupDays(), collapseSeconds, drawCollapse(), drawMatter(), swirl(), drawPlasma(), drawStellarFrame(), drawStellarOptics()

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
Nodes (20): decodeEarth(), asImage(), buildPlanetTextures(), fs, overviewMap(), path, staticDir, assert (+12 more)

### Community 41 - "meteors.js"
Cohesion: 0.19
Nodes (28): entryAtmosphere(), getLabProfiles(), drawContactSpray(), clipToHorizon(), drawEjectaCurtain(), ejectaCurtain(), ejectaGravity(), ejectaLanding() (+20 more)

### Community 42 - "ref_node_path"
Cohesion: 0.09
Nodes (16): entries, flowEntries, flowTiles, fs, path, tiles, fs, path (+8 more)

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
Cohesion: 0.14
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

### Community 56 - "modules.cjs"
Cohesion: 0.13
Nodes (14): allowed, assert, bodies, circle, first, fs, lab, orbitalState (+6 more)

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
Cohesion: 0.19
Nodes (19): getCollisions(), contactBounds(), contactView(), spheroidDepth(), diskPlayback(), shortArc(), globeExtent(), globeResolution() (+11 more)

### Community 63 - "Reprodução temporal"
Cohesion: 0.14
Nodes (12): assert, context, film, from, fs, millennium, originals, playback (+4 more)

### Community 64 - "Atlas de nuvens"
Cohesion: 0.19
Nodes (11): clamp(), cross(), earth, fbm(), fs, noise(), path, pixels (+3 more)

### Community 65 - "GPU e reprodução"
Cohesion: 0.17
Nodes (5): FixtureTest, locations(), ProjectTest, query(), snapshot()

### Community 66 - "ease"
Cohesion: 0.21
Nodes (18): createKilonovaPainter(), frameSize(), kilonovaContact, kilonovaDuration, colors, drawNeutronOrbit(), drawOrbitLabel(), drawWake() (+10 more)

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
Cohesion: 0.18
Nodes (28): bandScore(), GAME_FACTOR_TARGETS, gameAction(), gameExplanation(), gameMetrics(), liquidWaterTarget(), oxygenPressure(), recordGame() (+20 more)

### Community 71 - "model.js"
Cohesion: 0.19
Nodes (23): addBody(), LIGHT_KM_PER_SECOND, isHexColor(), validateNumber(), validateSimulationSpeed(), validateVector(), isKilonovaContact(), kilonovaBalance() (+15 more)

### Community 72 - "shader-giants.js"
Cohesion: 0.15
Nodes (12): EARTH_RADIUS_KM, giantWeatherShader, jovianWake() [GLSL], jovianJets() [GLSL], redSpot() [GLSL], spinCloud() [GLSL], jovianBelts() [GLSL], saturnBelts() [GLSL] (+4 more)

### Community 73 - "stellar-lab.js"
Cohesion: 0.15
Nodes (31): applyStellarExperiment(), interpolate(), stellarAdjustments(), adjust(), clamp(), agingTrackPoint(), predictAging(), stellarProgress() (+23 more)

### Community 74 - "standalone.cjs"
Cohesion: 0.15
Nodes (15): assert, checkPortable(), checkTextureBlocks(), files, forbidden, fs, initial, launcher (+7 more)

### Community 75 - "Publicação do simulador"
Cohesion: 0.05
Nodes (40): afterFeeding, approaching, assert, bare, base, binary, center(), contact (+32 more)

### Community 76 - "simulation.d.ts"
Cohesion: 0.05
Nodes (52): diskMotion(), evolve(), nextConjunction(), validateBody(), collisions, contact(), downrange(), heatAfterTide() (+44 more)

### Community 77 - "Interface de civilizações"
Cohesion: 0.39
Nodes (10): getInterstellar(), getStarCatalog(), createCivilizationController(), buildOutpost(), interstellarName(), returnToCivilization(), strategyAction(), updateCivilization() (+2 more)

### Community 78 - "app/scene.js"
Cohesion: 0.27
Nodes (15): orbitalReference(), ringExtent(), markBarycenter(), systemSpan(), createSceneController(), drawFocusedWorld(), drawScene(), focusedWorld() (+7 more)

### Community 79 - "stellar-binary.cjs"
Cohesion: 0.05
Nodes (37): aimed, assert, blackHole, center, collision, compactSystem, context, copy() (+29 more)

### Community 80 - "Choque de nuvens"
Cohesion: 0.12
Nodes (14): assert, coast, env, fs, point, pushed, renderer, source (+6 more)

### Community 81 - "browser.cjs"
Cohesion: 0.18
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

### Community 85 - "browser-sources.cjs"
Cohesion: 0.11
Nodes (14): buildOffline(), path, buildBrowserSources(), compile(), entries, fs, path, { rollup } (+6 more)

### Community 86 - "encounter.js"
Cohesion: 0.10
Nodes (30): encounterBlackHole(), finishPassage(), auPerDayToKmPerSecond(), auPerDayToMetersPerSecond(), canApproach(), companion(), predictBlackHoleEncounter(), encounterArc() (+22 more)

### Community 87 - "kilonova-ejecta.js"
Cohesion: 0.29
Nodes (10): blueComponent, redComponent, buildCloud(), cloudRenderer(), project(), createKilonovaEjecta(), deposit(), drawFilaments() (+2 more)

### Community 88 - "shader-merging-surfaces.js"
Cohesion: 0.40
Nodes (4): plateFault() [GLSL], mergingWorld() [GLSL], exposedImpactMaterial() [GLSL], giantSlabs() [GLSL]

### Community 89 - "Sucessão ecológica"
Cohesion: 0.20
Nodes (8): assert, b, c, ctx, fs, saved, sim, vm

### Community 90 - "galaxy/galaxy-renderer.js"
Cohesion: 0.27
Nodes (13): rotate(), rotationRate(), armStrength(), generateStars(), modelPosition(), orbitConstants, orbitFrequencies(), SPIRAL_MODEL (+5 more)

### Community 91 - "Início de impactos"
Cohesion: 0.20
Nodes (6): assert, code, earth, environment(), fs, vm

### Community 92 - "units.js"
Cohesion: 0.23
Nodes (11): launchCollision(), launchDemoImpact(), releaseMoons(), normal, tangent, degreesToRadians(), EARTH_MASS_IN_SOLAR_MASSES, G (+3 more)

### Community 93 - "assert"
Cohesion: 0.07
Nodes (27): ringlets() [GLSL], saturnRings() [GLSL], atmosphereColor() [GLSL], region() [GLSL], marsChasma() [GLSL], hash3() [GLSL], craterMaterial() [GLSL], stoneGrain() [GLSL] (+19 more)

### Community 94 - "Evolução prolongada"
Cohesion: 0.15
Nodes (35): SECONDS_PER_DAY, breaksMoon(), disperseRings(), hasRings(), startExposure(), startStellarEffects(), stellarReading(), trackStellarWorlds() (+27 more)

### Community 95 - "reading"
Cohesion: 0.29
Nodes (6): plasmaPermute() [GLSL], plasmaNoise() [GLSL], granulation() [GLSL], plasmaEjection() [GLSL], plasmaHash() [GLSL], stellarSurface() [GLSL]

### Community 96 - "mapVector"
Cohesion: 0.18
Nodes (26): updateCatalog(), cross(), dot(), mapVector(), advanceEllipse(), advanceHyperbola(), catalogOrbit(), driftConic() (+18 more)

### Community 97 - "Iluminação na GPU"
Cohesion: 0.43
Nodes (7): assert, check(), checkEarth(), lights, radiusPixels(), scenes(), views

### Community 98 - "Comparação de trajetórias"
Cohesion: 0.20
Nodes (22): advanceBase(), basePower(), build(), conquer(), fresh(), launch(), launchOrigin(), luminosity() (+14 more)

### Community 99 - "stellar-pair.js"
Cohesion: 0.24
Nodes (13): METERS_PER_AU, SOLAR_LUMINOSITY_W, SOLAR_RADIUS_KM, stellarColor(), stellarMerger(), activities, engulfedBodies(), luminositySolar() (+5 more)

### Community 100 - "star-layer.js"
Cohesion: 0.10
Nodes (16): createAccretionPass(), orbit() [GLSL], gas() [GLSL], main() [GLSL], main() [GLSL], diskShell(), main() [GLSL], peak() [GLSL] (+8 more)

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

### Community 105 - "stellar-surface.js"
Cohesion: 0.24
Nodes (13): inputs, interstellar, lab, evolveTemperature(), areaMeters2(), damageLife(), depositPulse(), escapeGas() (+5 more)

### Community 106 - "stars/accretion.js"
Cohesion: 0.20
Nodes (18): integrate(), accelerationsFor(), accretingRemnant(), accretionAt(), advanceAccretion(), combinedSupply(), drainDays, schwarzschildKm() (+10 more)

### Community 107 - "domain/planets/climate.js"
Cohesion: 0.21
Nodes (29): DAYS_PER_JULIAN_YEAR, GRAVITATIONAL_CONSTANT_SI, STEFAN_BOLTZMANN_SI, gameAdvance(), absorbedFlux(), analyse(), analyseGiant(), co2Inventory() (+21 more)

### Community 108 - "Verificação gráfica"
Cohesion: 0.27
Nodes (15): gameValidate(), finite(), maxStellarEvents, frontsOf(), historyOf(), initialValues, limits, measurement() (+7 more)

### Community 109 - "Configuração Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, tabWidth

### Community 114 - "Recursos da GPU"
Cohesion: 0.17
Nodes (11): arc(), channels(), createTimePlayback(), mix(), assert, ejecta, flux, near() (+3 more)

### Community 118 - "genesis.cjs"
Cohesion: 0.18
Nodes (8): assert, before, contact, elements, env, fs, shards, vm

### Community 119 - "setupStellarBinary"
Cohesion: 0.18
Nodes (23): headOnApproach(), binaryTracks(), componentColor(), componentLabel(), drawBinaryView(), drawFeeding(), drawSystemLabels(), orbitColors (+15 more)

### Community 120 - "earth-clouds.cjs"
Cohesion: 0.17
Nodes (11): assert, body, clean, cloudy, contexts, env, fs, image (+3 more)

### Community 121 - "gpu-aftermath.cjs"
Cohesion: 0.83
Nodes (3): assert, check(), scenes()

### Community 122 - "million-years.cjs"
Cohesion: 0.25
Nodes (6): assert, ctx, fs, result, sim, vm

### Community 123 - "portable-maps.cjs"
Cohesion: 0.25
Nodes (13): asciiPairs, decodePortableImage(), digit(), extraPairs, asciiDigit(), encodePortableImage(), textureFiles(), decodeMap() (+5 more)

### Community 125 - "surface-maps.cjs"
Cohesion: 0.14
Nodes (11): assert, crypto, env, fs, manifest, renderer, rgb, rgba (+3 more)

### Community 126 - "services.js"
Cohesion: 0.42
Nodes (7): createLocalSimulation(), createTimePlayback(), getTimeWorker(), createClockController(), adaptiveSpeedLimit(), advanceTimeInWorker(), updateAdaptiveTime()

### Community 127 - "galaxy/coordinates.js"
Cohesion: 0.36
Nodes (6): LIGHT_YEARS_PER_PARSEC, colors, makeCatalog(), CENTRAL_BLACK_HOLE, EQUATORIAL_TO_GALACTIC, toGalactic()

### Community 128 - "repeated-meteors.cjs"
Cohesion: 0.17
Nodes (8): assert, calls, elements, env, fs, gl, graphics, vm

### Community 129 - "effects"
Cohesion: 0.40
Nodes (5): body(), effects(), events(), frontOf(), reading()

### Community 132 - "planets/planet-renderer.js"
Cohesion: 0.11
Nodes (39): getLab(), blendView(), civilizationAppearance(), homeView(), surfaceClimate(), surfaceFlood(), pickSurface(), rotateView() (+31 more)

### Community 133 - "diagnostics.cjs"
Cohesion: 0.31
Nodes (8): run(), assert, baseline, candidate, assert, compare(), median(), summarize()

### Community 134 - "preview-genesis.cjs"
Cohesion: 0.22
Nodes (7): assert, frames, fs, path, { pathToFileURL }, replayOnly, root

### Community 135 - "createCompactBodyPainter"
Cohesion: 0.36
Nodes (7): drawBlackHoleLight(), drawDisk(), lensedSky(), silhouette(), createCompactBodyPainter(), compactGlow(), drawCompactBody()

### Community 137 - "checkLaunch"
Cohesion: 0.29
Nodes (11): stellarPair(), pairOf(), assert, central(), checkLaunch(), checkRestore(), clock(), copy() (+3 more)

### Community 138 - "earth-canvas.js"
Cohesion: 0.47
Nodes (7): spinVector(), drawEarthCanvas(), drawStellarSurface(), mix(), stellarColor(), stellarMaterial(), surfaceFrame()

### Community 139 - "createComparisonController"
Cohesion: 0.31
Nodes (7): createOrbitComparison(), createComparisonController(), receiveOrbitComparison(), startOrbitComparison(), stopOrbitComparison(), updateComparisonReadout(), updateImpactHistory()

### Community 141 - "createStellarPlayer"
Cohesion: 0.39
Nodes (5): createStellarPlayer(), close(), play(), returnToLab(), showActions()

### Community 142 - "black-hole-browser.cjs"
Cohesion: 0.38
Nodes (8): assert, checkCollapse(), checkEncounter(), checkMobileBlackHole(), { pathToFileURL }, primary(), sampleLight(), waitForResult()

### Community 144 - "auPerDayToKmPerSecond"
Cohesion: 0.43
Nodes (7): getComets(), createCreationController(), choosePreset(), moonDefaults(), orbitPreviewPoint(), updateFriendlyOrbit(), updateReplacement()

### Community 145 - "ref_node_vm"
Cohesion: 0.11
Nodes (13): assert, env, fs, names, vm, assert, context, fs (+5 more)

### Community 146 - "preview-debris.cjs"
Cohesion: 0.22
Nodes (7): earth, env, fs, moon, sim, svg, vm

### Community 147 - "aftermath.js"
Cohesion: 0.50
Nodes (3): stormMaterial() [GLSL], returningWater() [GLSL], grazingTrack() [GLSL]

### Community 148 - "shader-contact-plume.js"
Cohesion: 0.50
Nodes (3): contactJet() [GLSL], contactEmission() [GLSL], giantEjectaVolume() [GLSL]

### Community 149 - "supernova-gas.js"
Cohesion: 0.39
Nodes (6): createGasLayers(), prepare(), createNoise(), paintGasRows(), ridge(), turbulence()

### Community 150 - "GalacticStarLayer"
Cohesion: 0.30
Nodes (5): drawBlackHole(), drawCanvasDisk(), randomSeed(), smooth(), GalacticStarLayer

### Community 151 - "checkStellarEncounters"
Cohesion: 0.31
Nodes (4): assert, checkStellarEncounters(), sampleMerger(), samplePreviewNames()

### Community 152 - "comparison.cjs"
Cohesion: 0.25
Nodes (4): assert, env, fs, vm

### Community 153 - "stellar-energy-browser.cjs"
Cohesion: 0.62
Nodes (6): assert, checkCooling(), checkRestoredCurve(), checkThermalPreview(), earth(), showReadings()

### Community 154 - "checkArrivals"
Cohesion: 0.43
Nodes (7): assert, checkArrivals(), effects(), event(), focus(), sampleRings(), count()

### Community 155 - "capture"
Cohesion: 0.40
Nodes (5): assert, bodyTexture(), capture(), captureStars(), checkStars()

### Community 157 - "kilonova-browser.cjs"
Cohesion: 0.60
Nodes (3): assert, checkKilonova(), sampleLight()

## Knowledge Gaps
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PlanetRenderer` connect `Perfis climáticos` to `meteors.js`, `planets/globe.js`, `simulation.d.ts`, `planets/planet-renderer.js`, `earth-canvas.js`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `app/app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0915915915915916 - nodes in this community are weakly interconnected._
- **Why does `KM_PER_AU` connect `units.js` to `app/app.js`, `stellar-launch.js`, `stellar-encounters.cjs`, `Projeção de impactos`, `Testes do renderizador`, `createGenesis`, `getPlanetRenderer`, `stellar-merger.js`, `kilonova.cjs`, `Lançamento estelar`, `meteors.js`, `planets/globe.js`, `planets/lab.js`, `stellar-lab.js`, `Publicação do simulador`, `simulation.d.ts`, `app/scene.js`, `stellar-binary.cjs`, `encounter.js`, `Evolução prolongada`, `mapVector`, `stellar-pair.js`, `stars/accretion.js`, `setupStellarBinary`, `planets/planet-renderer.js`, `application/comparison.js`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `Testes de GPU` be split into smaller, more focused modules?**
  _Cohesion score 0.04081632653061224 - nodes in this community are weakly interconnected._
- **Why does `degreesToRadians()` connect `units.js` to `laboratory/lab-ui.js`, `application/simulation.js`, `services.js`, `Controles planetários`, `planets/globe.js`, `planets/lab.js`, `model.js`, `encounter.js`, `galaxy/galaxy-renderer.js`, `stellar-pair.js`, `star-layer.js`, `planets/planet-renderer.js`, `auPerDayToKmPerSecond`, `GalacticStarLayer`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `laboratory/lab-ui.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07358156028368794 - nodes in this community are weakly interconnected._
- **Should `Testes da galáxia` be split into smaller, more focused modules?**
  _Cohesion score 0.047619047619047616 - nodes in this community are weakly interconnected._