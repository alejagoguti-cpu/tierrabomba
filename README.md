# Tierra Bomba en 3D

Modelo 3D navegable de toda la isla de Tierra Bomba (Cartagena de Indias), para volar sobre ella y caminarla. Se abre en el navegador, sin instalar nada.

**Estado: en construcción.** Ya están el relieve, la costa, el mar, la imagen satelital, el sol real, las 2.598 casas, las vías y la vegetación. Siguen el Fuerte de San Fernando, los muelles y más detalle en los barrios.

## Cómo se usa

- **Volar**: arrastrar gira, clic derecho o Mayús desplaza, rueda acerca, doble clic va a ese punto.
- **Caminar** (tecla V): W A S D, Mayús corre, T va muy rápido para cruzar la isla; arrastrar para mirar.
- **Entrar a las casas**: en toda la isla (unas 3.000 casas) la puerta está abierta; se entra caminando.
- **Sol**: la barra de abajo usa la posición real del sol en Cartagena (26 de diciembre de 2026).
- **Imagen**: guarda la vista actual.

## Qué se ve

- **Casas**: 3.129, cada una sale de su huella (catastro de la tesis más OpenStreetMap) y se modela con geometría real: muros con zócalo, ventanas y puertas hundidas con jambas, marcos y alféizares, rejas de varilla, persianas y postigos de madera, aleros, cumbreras, y techos de zinc, teja o losa con parapeto. Todos los techos son de lámina de zinc vieja, con hojas torcidas, óxido, remiendos y llantas o piedras encima. Las casas muestran deterioro: moho, humedad, pañete caído, grietas, muros desplomados, puntales, latas y tablas clavadas. La puerta mira a la vía más cercana y las paredes medianeras quedan ciegas. Muros, techos, zócalos, vías y suelo usan fotografías de materiales reales (texturas PBR). Los colores de pintura y el estilo de cada ventana son una interpretación (no hay fotos abiertas de las fachadas).
- **Interiores**: muy precarios. Bloque sin pañetar o pintura con moho, piso de tierra o cemento, techo de lámina, colchón en el piso, sillas plásticas, recipientes de agua y bolsas. Se arman al acercarse.
- **Calles**: arena con piedras, calles de cemento con andenes, pasto, basura, montones de desechos, charcos de agua sucia, maleza, postes con cables y acometidas, y ropa tendida.
- **Gente y animales**: vecinos, niños, cerdos, patos, gallinas y perros cerca de las casas y por las calles (modelos de Microsoft Rocketbox; no representan a ninguna persona real).
- **Colegios, iglesia, canchas y fuertes**: cinco colegios (se entra a las aulas), la iglesia de Caño del Oro con su plaza, la fachada gótica en ruinas y la casona sin techo, las canchas y los fuertes de San Fernando y San José con su planta de OpenStreetMap; el de San Fernando se recorre por el patio, la rampa y la muralla. El de San Fernando se calcó sobre la foto aérea y fotos propias y públicas (solo como referencia). Alturas y detalles aproximados.
- **Cielo**: foto con nubes de Poly Haven (kloofendal_48d_partly_cloudy, CC0), que también da la luz ambiente.
- **Vegetación**: el bosque lejano usa imágenes de árboles escaneados; a menos de unos 50 m entran modelos 3D reales (Island Tree de Poly Haven) y palmas de coco modeladas en código, con sombra y brisa. Los árboles se colocan donde la imagen satelital muestra copa y junto a las casas.
- **Mar**: color y espuma según la profundidad estimada.

## De dónde salen los datos

- Imagen satelital: Esri World Imagery (Esri, Maxar, Earthstar Geographics y la comunidad GIS), uso académico con atribución.
- Relieve: Terrain Tiles (Mapzen / AWS Open Data). Su resolución es de unos 30 m y puede errar varios metros en vertical.
- Silueta de la isla: línea de costa de OpenStreetMap (© colaboradores de OpenStreetMap, ODbL), procesada en la tesis.
- Construcciones, geomorfología, patrimonio y capas de erosión: tesis *Planificación y adaptación territorial frente a la pérdida de suelo costero en Tierra Bomba* (Alejandra Gómez, Ana Casas, 2026) y MIDAS (Alcaldía de Cartagena, INVEMAR).
- Texturas fotográficas PBR (Poly Haven, CC0): beige_wall_002, concrete_wall_007, concrete_wall_008, corrugated_iron, clay_roof_tiles_02, concrete_floor_01, concrete_pavement, gravel_road, coast_sand_01, dry_ground_01, forest_ground_05, coral_fort_wall_01, worn_mossy_plasterwall, worn_plaster_wall, damaged_plaster, rusty_corrugated_iron, worn_corrugated_iron, rusty_metal_sheet, brown_mud_rocks_01, brown_mud_03, brown_mud_leaves_01, damaged_concrete_floor, weathered_peeling_timber, sandy_gravel_02, brick_wall_006, gravelly_sand.
- Colores de las casas, piso de arena, calles de cemento, andenes y ladrillo a la vista: ajustados con fotos propias de Bocachica, usadas solo como referencia (no se copió ningún píxel).
- Edificios: huellas de la tesis (catastro) y las de OpenStreetMap que el catastro no trae (© colaboradores de OpenStreetMap, ODbL). Vías: OpenStreetMap, desplazadas hasta calzar con las calles que se ven en la imagen.
- Muebles escaneados (Poly Haven, CC0).
- Personas y animales: Microsoft Rocketbox (MIT). En algunas figuras se ajustó el color de piel y pelo en la textura.
- Motor 3D: three.js (MIT). Árboles 3D: Island Tree 01 y 02 (Poly Haven, CC0). Texturas, cielos y árboles: Poly Haven y ambientCG (CC0).

- Cartagena (Bocagrande, El Laguito, Castillogrande): 7.884 edificios con su huella, pisos, altura y nombre, calles y árboles de Overture Maps (OpenStreetMap, Google Open Buildings y Microsoft ML Buildings; ODbL). Solo unos 900 traen altura o pisos; en el resto la altura es estimada por tamaño. Las fachadas (ventanas, balcones, colores) son generadas, no fotos de cada edificio. Se reconstruye con `python3 scripts/ciudad_overture.py`.

## Límites

- El deterioro, la basura, los postes, la ropa y los interiores son una ambientación supuesta: no corresponden a ninguna casa ni calle en particular. No sirven como registro del estado real de las viviendas.
- Las alturas de las casas son de referencia (una planta, o dos en las más grandes), no medidas.
- Puede faltar alguna casa donde ni el catastro ni OpenStreetMap la registran, y alguna vía queda corrida unos metros respecto a la calle real.
- Los árboles son una estimación a partir de la copa visible: no hay censo de la isla.
- El fondo del mar y su profundidad son una estimación a partir de la distancia a la costa, no una batimetría.
- No hay fotos abiertas de fachadas de la isla (Panoramax no tiene ninguna ahí); las casas se arman con materiales y proporciones, no con fotos de cada una.
- Las imágenes satelitales tienen fecha propia; algo puede haber cambiado.
- Sirve para estudiar y presentar. Para construir hace falta el levantamiento en sitio.

## Reconstruir los datos

```
python3 scripts/descargar.py todo      # teselas satelitales, relieve y capas de OSM -> crudo/
python3 scripts/preparar_suelo.py      # piezas de imagen, relieve y costa -> datos/
python3 scripts/preparar_objetos.py    # casas, vías, muelles y árboles -> datos/
python3 scripts/alinear_vias.py --aplicar   # calza las vías de OSM con las calles de la imagen
python3 scripts/pbr.py                 # texturas PBR de Poly Haven -> g/pbr/
python3 scripts/techos.py              # foto de cada techo (z19) -> g/techos.webp y campo "at" de casas.json (correr después de preparar_objetos)
```
Probar en local: `python3 -m http.server 8000` desde esta carpeta.

- Hojas de los árboles: fotografías de ambientCG (LeafSet005, 014 y 024, CC0).
- Techos calcados casa por casa sobre World Imagery (Esri), solo como referencia de posición, tamaño y color; no se publica la imagen.
- Corteza: Poly Haven bark_brown_02 (CC0).
- Silueta de Cartagena: huellas aproximadas y alturas estimadas.
- Cielo: Poly Haven kloofendal_overcast_puresky; suelo: gravel_ground_01 (CC0).
- Vista de Bocachica y del mapa: rótulos, rompeolas, muelles y edificios del fondo aproximados.
