# Flujos del sistema y revisión (actualizado 19 nov 2026)

Mapa de qué hace cada persona y por dónde pasa la información. Sirve para revisar un cambio antes
de hacerlo: si toca un flujo, se prueba el flujo completo, no solo la pantalla.

## Los flujos

| Flujo | Recorrido | Quién | Prueba de punta a punta |
|---|---|---|---|
| Día de consulta | Cliente y mascota → **cola** → atención (SOAP, cargos) → cerrar → **caja** cobra → boleta/factura → cierre de caja con reporte | Recepción, veterinario, caja | `e2e/dia-completo` |
| Caja del día | **Abrir** (inicial; "igual que la última vez") → cobrar (efectivo con recibido obligatorio, Yape/Plin/tarjeta, pago dividido) → **egresos** (nunca más que el efectivo del cajón; "Retiro del dueño") → **cerrar** (contar por billetes y monedas, revisar apps, motivo si hay diferencia) → **reporte de cierre** 80 mm/PDF con firmas. Caja de otro día: aviso para cerrarla | Caja, recepción, admin | backend `cash.e2e`, frontend `cash.page.spec`, `closing.page.spec` |
| Consulta con cita | **Agenda** → "Llegó" (pasa a la cola) → SOAP → vacuna → receta → consentimiento → cobro | Recepción, veterinario | `e2e/consulta-completa` |
| Próxima cita recomendada | En la consulta, debajo de «Plan y tratamiento»: **Próxima cita (opcional)** con 7 días · 15 días · 1 mes o calendario (desde mañana, hasta un año; se guarda sola; «El dueño leerá: …»; aviso ámbar si ese día la clínica no atiende, no bloquea). **Solo recomienda, no reserva.** Sale en la **receta impresa** («PRÓXIMA CITA · RECOMENDACIÓN DEL MÉDICO … Para reservar tu cita, acércate a recepción o llama al …») y en **Para el dueño** (WhatsApp/A5), también sin receta. Resumen de la atención: «el dueño aún no la reserva» + **Agendar cita** (Citas con mascota, médico, fecha y motivo «Control» ya puestos; queda unida a la atención) → «Reservada: …»; si la cancelan vuelve a «sin reservar». Cerrada la atención, queda fija. Recepción no la cambia | Veterinario la recomienda; recepción la agenda | backend `visits.e2e`, frontend `visit.page.spec`, `next-visit.spec`, `owner-instructions.spec`, `prescription-print.page.spec`, `agenda.page.spec` |
| Receta (dosis en lenguaje del dueño) | En la atención, **Nueva receta**: arriba se ven nombre, **peso** (de hoy o el último) y **alergias** (en ámbar). Cada medicamento sugiere, con un toque, la **Cantidad** (½ · 1 · 2 tableta; Capa fina; 1 · 2 · 4 gotas; 2,5 · 5 · 10 ml; 1 pipeta) y **Dónde** (Zona afectada; Ambos oídos / derecho / izquierdo; Ambos ojos…; En la nuca). El tipo sale del nombre del producto o su presentación (crema, tubo, gotas óticas, colirio, ungüento oftálmico, jarabe, sobre, spray, collar, pipeta, shampoo, tableta) o de la **Vía** elegida. Si no se reconoce (un nombre comercial como «Dermicare») y aún no hay vía ni dosis, aparece **«¿Qué tipo de medicamento es?»** (Tableta · Crema o pomada · Gotas óticas · Colirio o ungüento ojos · Jarabe · Polvo o sobre · Spray · Pipeta · Collar · Inyectable · Otro): un toque pone vía, cantidad y lugar; desaparece al elegir o al escribir; «Cambiar tipo» la vuelve a mostrar (reemplaza solo lo que puso el sistema); «Otro» deja todo a mano. Lo escrito con mayúsculas puestas se muestra normal en la frase y el nombre largo en mayúsculas sale con inicial («DERMICARE6» → «Dermicare6»; siglas como B12 se respetan); lo guardado no cambia. Una crema o pipeta llega con vía, cantidad y lugar ya puestos. Todo sigue siendo texto libre: lo que el médico escribe se respeta. El lugar se guarda junto a la vía («Ótica · ambos oídos»). Debajo, **«Así sale en la receta y en «Para el dueño»»**: «Aplicar 4 gotas en ambos oídos, cada 12 horas, por 10 días. Uso externo.». La misma frase sale en la receta impresa, «Para el dueño» (WhatsApp), el portal y la historia. Solo en tabletas se calcula cuánto entregar (cremas, gotas, jarabes, pipetas: lo escribe el médico). Duración **Uso continuo** → «no suspender sin indicación del veterinario». Frecuencias nuevas: cada 6 horas, una vez por semana, una vez al mes. Indicaciones rápidas: «Evitar que se lama (collar isabelino)», «Dar con comida». Recetas viejas: si la vía no se reconoce, se muestran como antes | Veterinario | frontend `rx.spec`, `prescription-form.component.spec`, `owner-instructions.spec`, `pet-history.page.spec` |
| Grooming | **Nuevo ingreso** (checklist, recojo y precio de movilidad) → tablero En espera → Baño → Corte → Listo → aviso WhatsApp → entregar → caja | Recepción, groomer | `e2e/grooming-dia` |
| Presupuesto | Crear → el dueño acepta → **mandar a la cola** → el veterinario lo carga dentro de la atención → caja. Documento: el nombre largo de la clínica pasa a dos líneas sin mover el recuadro del número; «Dscto.» solo si hay descuentos; en celular primero «No aceptó / Aceptó», luego WhatsApp, luego Imprimir/PDF, y el Seguimiento antes del documento. Varias hojas: corte entre filas, títulos de la tabla repetidos, «PR-… · Hoja X de Y» al pie y «continuación» arriba; total + condiciones + firmas juntos; firma con 25 mm y el DNI registrado del dueño (o línea para llenar) y fecha | Recepción, veterinario | backend `estimates.e2e` |
| Venta de mostrador | Caja → "Venta de mostrador" → cliente varios o registrado → cobro (boleta con DNI si supera S/ 700) | Caja | backend `cash.e2e` |
| Examen directo (sin consulta) | Quien trae la orden de otro veterinario y solo quiere el examen: el examen se crea en Servicios y precios con la categoría **Examen directo** → Caja → "Venta de mostrador" → se busca (sale marcado «Examen directo») → cobro. Sin mascota, atención ni historia; el resultado no queda en el sistema. No sale en la atención, presupuestos ni hospitalización (el servidor lo rechaza: ahí va el de Laboratorio). El nombre no puede repetir el de Laboratorio: el formulario sugiere «… (directo)» con un clic | Admin crea; caja cobra | backend `cash.e2e`, frontend `cash.page.spec`, `care-services.page.spec` |
| Exámenes | En la atención: **Pedir examen** (uno o varios, en la clínica o laboratorio externo) → cargo a la cuenta → muestra → resultado (**varios** PDF/fotos y/o valores, lo sube recepción; en celular "Tomar foto" / "Tomar otra foto"; se suben de a uno y se suman a los anteriores hasta la revisión, máx. 20 por examen; si uno falla los demás quedan) → **el veterinario revisa e interpreta** (ve especie, raza, edad y peso) → recién ahí "Avisar al dueño" por WhatsApp. Más de 3 días sin resultado: demorado en Exámenes e Inicio. En Exámenes: agrupados por mascota y atención, un botón por fila (el siguiente paso), buscador y lugar. **Cancelar** (médico o admin, antes del resultado): sin pagar se quita de la cuenta; ya pagado el cobro se queda (devolución con nota de crédito) | Veterinario pide, revisa y cancela; recepción toma muestra, sube y avisa | backend `lab-orders.e2e`, frontend `lab-orders.component.spec`, `lab-orders.page.spec` |
| Hospitalización | Internar → indicaciones y registros por turno → alta → cargos a caja | Veterinario | backend `hospitalization.e2e` |
| Carga inicial del inventario | Inventario → **Importar Excel**: plantilla → subir → revisar (errores en rojo, avisos en ámbar) → importar. Varios lotes por producto; nunca sobrescribe; repetir no duplica | Admin | backend `product-import.e2e`, `product-rows.spec` |
| Inventario | **Recibir compra** (ficha del proveedor: varias líneas con lote, vencimiento y costo sin IGV) → salidas por FEFO desde cargos/recetas → conteo y ajuste (solo admin); alerta de stock bajo | Admin, veterinario | `e2e/compra-completa`, backend `inventory.e2e`, `purchases.e2e` |
| Comprobantes | Cobro → cola de envío a SUNAT con reintentos → nota de crédito al anular (administrador, desde el ticket; en Comprobantes ⋯ "Anular cobro…"). **Rechazado** por SUNAT: "Corregir" emite otro del mismo tipo con DNI/RUC/nombre corregido (sin nota de crédito, sin tocar caja) y deja de ser problema. **Cambiar a factura** (⋯): solo dentro del mes de la boleta | Caja, admin | backend `billing.e2e`, frontend `documents.page.spec` |
| Factura en el cobro | Al abrir el cobro (o elegir el cliente en Venta de mostrador) se piden **una vez** sus datos de facturación: elegir **Factura** muestra al instante «Factura a … · RUC …» y alternar boleta ↔ factura no repite la consulta (se olvidan al cerrar el cobro). **Cambiar**: el RUC guardado queda seleccionado para escribir encima; al escribir otro RUC, la razón social y la dirección pasan a ser las del RUC nuevo (lo escrito a mano se respeta); **«Usar el guardado: …»** vuelve a lo de la ficha. Al cobrar con otro RUC, queda en la ficha. Un RUC/DNI ya encontrado no se vuelve a consultar (30 min); lo no encontrado sí | Caja, recepción | frontend `cash.page.spec`, `billing.service.spec` |
| Cobro de otro día | Panel de cobro (Cobrar y Venta de mostrador): la pastilla **«📅 Hoy dd/mm»** junto a «Comprobante» abre el panel → **Ayer** o **Anteayer** se aplica y cierra el panel (la pastilla queda en azul «Ayer dd/mm», mide siempre lo mismo; **Hoy** vuelve al cobro normal) → la boleta/factura sale con esa fecha (SUNAT la recibe hasta 3 días después; 2 deja margen). El botón dice «Cobrar S/ … · boleta del dd/mm». Sin motivo: queda en Actividad (Para revisar → Facturación) quién, qué comprobante y qué fecha. El dinero entra en la caja abierta y los reportes de cobros siguen por el día del cobro; Comprobantes, el Excel y el reporte por comprobantes van por la fecha de emisión (ese día los totales no coinciden). Nota de venta: sin fecha. Fecha del mes anterior: aviso para confirmar con el contador. Ticket: «Fecha de emisión» + «Registrado»; A4: pie «Registrado el…»; lista: «dd/mm/aaaa · registrado el dd/mm». **Por cobrar:** cuentas con más de 2 días → aviso «N cuentas tienen más de 2 días sin cobrar» (filtro «Ver solo esas»), «hace N días · desde dd/mm» y una línea al cerrar caja. Facturación detenida: el aviso dice hasta cuándo SUNAT recibe el comprobante más antiguo en cola. El servidor valida todo (solo ayer/anteayer, nunca nota de venta) | Caja, recepción, admin | backend `billing.e2e`, frontend `cash.page.spec`, `ticket.page.spec`, `documents.page.spec`, `document-sheet.spec` |
| Nota de venta → boleta o factura | Comprobantes → **Notas de venta**: botón **«Emitir boleta»** en cada nota vigente (también **«Emitir boleta o factura»** en su ticket); no aparece si está anulada o sin facturación activa. Ventana «Boleta o factura de NV-…»: lo cobrado, Boleta/Factura (factura: RUC guardado con «Cambiar», o se escribe y se guarda en la ficha), a nombre de quién y la fecha: **hasta anteayer, la de la venta** (como en Caja); más antigua, **hoy** (aviso amarillo; otro mes: «Avísale al contador»). Abono: la boleta es solo por lo pagado ese día. No cobra de nuevo ni toca caja, stock o cuenta. Botones bloqueados mientras emite; si otra persona ya la emitió, lo dice con «Ver boleta». Emitida: aviso y se abre su ticket («Fecha de emisión» + «Cobrado»). Buscar NV-… en Notas de venta dice qué comprobante tiene; en Comprobantes SUNAT encuentra la boleta («de NV-… (cobrada el dd/mm)»); el A4 de la nota abre el de la boleta. Actividad: «Emitió boleta o factura de una nota de venta» | Caja, recepción, admin | backend `billing.e2e`, frontend `sale-note-issue.component.spec`, `sale-notes.page.spec`, `ticket.page.spec`, `sale-note-print.page.spec` |
| Totales de comprobantes | Las tarjetas de Comprobantes SUNAT (boletas, facturas, notas de crédito, ventas netas) y de Notas de venta **solo las ve el administrador**; el servidor no se las envía a recepción ni a caja (ven la lista con cada importe) | Admin | backend `billing.e2e`, `cash.e2e`, frontend `documents.page.spec`, `sale-notes.page.spec` |
| Notas de venta | Comprobantes → pestaña **Notas de venta**: cobros sin boleta ni factura (no van a SUNAT). Buscar por NV-000123/cliente/DNI y periodo; tarjetas "Notas de venta" (vigentes) y "Anuladas" (solo el administrador); **Emitir boleta** (ver «Nota de venta → boleta o factura»); **A4** (PDF/WhatsApp, sin IGV ni QR, abono con saldo, sello "Anulada") y **Ticket** (solo total). Pie: "No es comprobante de pago." Anular sigue en Caja | Caja, admin | backend `cash.e2e`/`billing.e2e`, frontend `sale-note-print.page.spec`, `ticket.page.spec` |
| Facturación vigilada | Revisión sola de la conexión con el PSE (00, 06, 12 y 18 h) y en cada envío → si el token no sirve o el servicio está cortado: **banner rojo** + un aviso → se sigue cobrando (los comprobantes esperan en cola) → el dueño pega el token / paga → **se reenvían solos**. Sin aceptar pasado un día → aviso al admin | Sistema; admin actúa; caja se entera | backend `billing.e2e` (salud de la conexión), `billing-health.checker.spec` |
| Avisos del sistema | Campana (pendientes de siempre + lo de hoy, por rol) y **banners** arriba de todas las pantallas mientras dure un problema (ver "Quién ve qué aviso") | Todos, según el rol | frontend `system-banners.component.spec`, backend `billing.e2e` |
| Velocidad: imágenes y pantallas | «Archivos y consentimientos» muestra **miniaturas** (WebP ≤ 480 px, se crean al primer pedido y se guardan; si la imagen no se lee, el original); al abrir, el **original sin cambios**. Archivos, miniaturas y logo (`?v=`) se **guardan en el navegador** (`private, max-age=1 año, immutable`); los errores no. Las demás pantallas se bajan en segundo plano 3 s después de entrar (no con ahorro de datos). Avisos: no se repite la consulta dentro de 5 s (forzada al corregir el token) | Todos | backend `documents.e2e`, `clinic-users.e2e`, frontend `pet-documents.component.spec`, `notifications.service.spec`, `idle-preloading.spec` |
| Publicar una versión nueva | Sin recargar a mano: cada 5 min y al volver a la pestaña revisa la versión (lee `/`, que nunca se guarda); si hay nueva, la **próxima pantalla** abre con ella (solo si la pantalla actual deja salir; nunca en medio de un cobro). Pantalla vieja borrada del servidor → recarga una vez y la abre. Servidor reiniciándose: GET se reintenta solo (2, 5, 10 s); POST/PUT no (sin cobro doble) y el mensaje dice «El sistema se está actualizando…». Precarga solo de las pantallas del rol. Caddy: rutas de la app con `no-cache` | Todos | frontend `version-update.service.spec`, `retry.interceptor.spec`, `idle-preloading.spec`, `validators.spec`; prueba de punta a punta con Caddy |
| Avisos al dueño | Vacunas (lista de refuerzos) y Agenda (cita) → WhatsApp marcado; portal del dueño → avisos al celular y calendario | Recepción, dueño | backend `reminders.e2e`, `portal.e2e` |
| Números | Un cobro aparece igual en caja, inicio y reportes; anularlo lo saca de todos | Admin | `e2e/numeros-cuadran` |

## Quién ve qué aviso

| Aviso | Dónde | Soporte técnico | Dueño (administrador) | Caja y recepción | Veterinario | Groomer |
|---|---|---|---|---|---|---|
| Facturación detenida (token o servicio cortado) | Banner rojo, no se oculta + campana | Sí, con "Actualizar token" | Sí, con "Ver comprobantes": "sigue cobrando, avisa a soporte técnico" (sin hablar de tokens) | Sí, sin botón: "avisa al administrador" | No | No |
| Token de Mifact con 5 meses, cupo del mes, vencimientos (plan, dominio, servidor) | Banner ámbar o rojo | Sí | No | No | No | No |
| Sin conexión con el PSE (3 revisiones sin respuesta) | Banner ámbar, se oculta hasta mañana | Sí | Sí | Sí | No | No |
| Comprobantes con problemas (rechazados o detenidos) | Contador de la campana | Sí | Sí | Sí | No | No |
| Comprobante sin aceptar hace más de un día | Contador de la campana | Sí | No | No | No |
| Comprobante rechazado por SUNAT o con datos mal | Campana (lo de hoy) | Sí | No | No | No |
| Cambio en la configuración de facturación o del token | Campana | Sí | No | No | No |
| Caja abierta desde otro día | Contador + aviso en Caja | Sí | Sí | No | No |
| Urgencias, dosis atrasadas, exámenes por revisar | Contador de la campana | Según su trabajo | Según su trabajo | Sí | — |

Los banners salen en un solo lugar, arriba del contenido: el más grave primero y "+N avisos" para
el resto. Rojo = algo que impide trabajar bien hasta resolverlo; ámbar = conviene saberlo. Nunca
salen en simulación (demo).

**Movimiento de los avisos:** solo `transform` y `opacity`, una vez y corto (entrada 170–220 ms,
salida 110–130 ms; clases `panel-*`, `banner-*`, `bell-ring` en `styles.css`). Nada en bucle, sin
librerías y sin desenfoque en barras que se desplazan. Con "reducir movimiento" todo es un fundido.

## Revisión del 10 de noviembre

- **Pruebas:** backend 119 unitarias y 160 de integración, frontend 183, Playwright 4 recorridos
  completos. Todo en verde.
- **Recorrido de pantallas:** 47 rutas con 6 combinaciones de rol y equipo (administrador en
  escritorio y celular; veterinario, recepción, caja y groomer en escritorio). Sin errores de la
  API (4xx/5xx), sin errores de JavaScript, sin pantallas vacías y sin desborde horizontal en el
  celular. Las rutas sin permiso devuelven al inicio, como corresponde.
- **Datos:** cada boleta cuadra con sus pagos, ningún lote con stock negativo y ningún presupuesto
  convertido sin atención.

### Lo que falló hoy y cómo se evita

| Qué pasó | Causa | Ahora |
|---|---|---|
| Vacunas en blanco | La web nueva con el backend viejo (no se reinició) | `actualizar-local.bat` reinicia el backend y espera a que responda; la pantalla ya no se rompe si falta un dato |
| Puerto 3000 ocupado | Backend de Docker y `npm run start:dev` a la vez | `actualizar-local.bat` lo detecta y avisa |
| Comandos pegados que se juntaban | Copiar y pegar en SSH | `deploy\subir-demo.bat` hace todo en el servidor |
| "Citas de mañana" en Vacunas | Flujo mal ubicado | El aviso de la cita está en la agenda |

### Acceso a la historia clínica (decidido el 10 nov)

- **Veterinario, recepción y administrador** ven la historia completa: atenciones, recetas,
  consentimientos, adjuntos, carnet y la lista de vacunas.
- **Caja** no la ve: cobra desde la cuenta del cliente (Caja y la ficha muestran lo pendiente).
- **Groomer** solo abre las atenciones de grooming (desde el tablero o la cola), sin adjuntos ni
  consentimientos.
- Se controla en el backend (403/404) y en la web (rutas, menú y enlaces ocultos). Prueba:
  `backend/test/clinical-access.e2e-spec.ts`.

### Menú (10 nov)

Lo más usado arriba: Inicio → **Recepción** (cola, citas, clientes) → **Baños y cortes** (grooming,
justo bajo Clientes desde el 3 dic) → **Clínica** (historias clínicas, atenciones, hospitalización,
exámenes, refuerzos, presupuestos) → **Caja** (caja, comprobantes) → **Gestión** (inventario, servicios,
plantillas, reportes, clínica, usuarios, actividad). Cada rol ve solo su parte (`core/layout/nav-items.ts`).
Algo nuevo se agrega en el grupo de quien lo usa; no se crean grupos de una sola opción.

### Compras y proveedores (12 nov)

- Viven en **Inventario** (pestañas Productos · Compras · Proveedores), no en otro menú. Las usan
  administrador y veterinario; recepción y caja no ven costos ni proveedores.
- **Decidido con el cliente:** el sistema **no hace pedidos** a proveedores ni lleva **deudas o
  pagos** a proveedores (eso lo maneja la clínica). Solo la **alerta de stock bajo** (campana,
  Inicio, filtro de Inventario), que depende del stock mínimo de cada producto.
- La clínica pasa la **ficha de compra** que le da el proveedor: una compra = un comprobante, un
  lote por línea. Entra todo o nada; la misma ficha no entra dos veces.
- El **costo se guarda sin IGV** (el margen es venta sin IGV menos costo). Los lotes antiguos
  quedan con el costo que tenían.
- Corregir el comprobante no toca el stock. **Anular** solo si nada se usó; si ya salió algo, se
  corrige con ajuste por conteo. Pagar al proveedor **no sale de la caja del día**.
- El Excel de compras es para el contador (solo administrador).
- **Reportes** (ventas, margen, inventario, control) se ven solo en pantalla, sin Excel; las listas largas tienen "Ver los N restantes".

### Comprobante en A4 y WhatsApp (15 nov)
- Cada comprobante (también la nota de crédito) tiene hoja A4 (`/comprobantes/:id/a4`): imprimir o guardar en PDF desde el navegador; no se guarda archivo.
- WhatsApp: "Abrir chat de WhatsApp" abre el chat del número escrito (aunque no esté en contactos) y ahí se adjunta el PDF guardado. No hay enlaces públicos a comprobantes.

### Insumos de servicios (16 nov)

- Un servicio lista los productos del inventario que gasta siempre (vacuna, jeringa, anestésico en ml,
  sutura, champú en ml). Al registrar el servicio se descuentan solos (FEFO); no se cobran aparte.
  Si falta stock, el servicio igual se registra y queda el faltante en Inventario. Quitar el cargo
  devuelve el stock. Un insumo controlado pide mascota, receta y veterinario con colegiatura.
- **Decisión por defecto (16 nov): no se controla lo de uso general** (guantes, algodón, alcohol, gasas
  no estériles, papel, desinfectante): no se registra en Inventario ni va en los servicios. Se
  controla solo vacunas, medicamentos, controlados, jeringas/agujas (como insumo) y lo que se vende.
  Si la clínica pide controlarlo: se crea el producto en Inventario y se descuenta con Registrar
  salida → Uso interno al abrir una caja (o se pone como insumo del servicio).
- El mismo producto puede ser insumo y venderse suelto (jeringas): comparten el mismo stock.
- El formulario muestra el costo de insumos (último costo de compra sin IGV) frente al precio sin IGV.
  Un producto usado como insumo en servicios activos no se desactiva.
- **Kardex:** lo que descuenta un servicio dice "Servicio" (y su motivo "Insumo de …"); "Uso interno"
  es solo lo registrado a mano con Registrar salida; "Venta", lo vendido suelto.
- **Faltantes:** si se usó sin stock, queda el faltante y **se regulariza solo con la próxima compra**
  de ese producto (se descuenta de lo que entra); si la compra no alcanza, sigue la alerta con lo que
  falta. Quitar el cargo devuelve el stock a sus mismos lotes y cierra su faltante.
- **Una compra solo se anula si no se usó nada de ella.** La unidad mínima no cambia si el producto
  ya tiene movimientos (se crea otro producto).
- **Configuración a revisar al instalar:** cada insumo solo en los servicios donde se usa **siempre**
  y en su unidad mínima (ej.: la jeringa en vacunas e inyectables, no en la consulta general; el suero
  en ml). Un error de cantidad descuenta de más en cada atención: el resumen de costo ("Te queda")
  ayuda a notarlo.

### Presupuestos (16 nov)

- **Para qué:** cualquier cosa que el dueño deba aceptar antes por su costo: cirugías, hospitalización
  estimada, tratamientos por sesiones, paquetes de exámenes, planes (cachorro, chequeo anual),
  productos por encargo, varias atenciones para una empresa o refugio. No para la consulta del día
  ni para la venta sin mascota (eso es venta de mostrador).
- **Estados:** Esperando respuesta → Aceptado → Cargado; o No aceptó. Pasado "Válido hasta" ya no
  se acepta: se hace uno nuevo con precios del día.
- **Mostrarlo:** imprimir (con firma del veterinario y conformidad del dueño) o WhatsApp con el
  resumen, el total con IGV y la vigencia.
- **Cargarlo:** desde el presupuesto aceptado se elige la atención abierta de la misma mascota; si no
  está en atención, "Mandar a la cola de hoy" y el veterinario lo carga al abrirla. Se carga una sola
  vez y recién ahí descuenta stock. Un medicamento controlado pide su receta retenida.
- **Precio:** el dueño nunca paga más de lo presupuestado. Si el catálogo subió, la diferencia va como
  descuento "Presupuesto PR-…"; si bajó, paga el precio nuevo.
- **No es comprobante de pago:** se cobra en caja como cualquier cargo de la atención.

### Comprobante en el cobro (14 nov)
- **Factura y boleta nunca se bloquean.** Si falta el dato, el mismo cobro pide **"Datos del comprador"**: RUC + razón social (dirección y correo opcionales) para la factura; DNI + nombre para la boleta de más de S/ 700 (700.00 justos no lo piden). Si el cliente registrado ya tiene DNI en su ficha, no se pide nada. La venta cargada no se pierde.
- Cliente con DNI que factura a **su empresa**: el RUC va a sus **datos de facturación** (su DNI no cambia) y la próxima factura sale sola ("Factura a … · Cambiar"). Cliente varios: se usa solo para ese comprobante. Se editan en la ficha del cliente.
- Al escribir un RUC o DNI válido se busca el nombre: primero en la clínica (gratis), luego en **APISPERU** si hay token (Configuración → Facturación). Si no aparece, se escribe a mano; RUC dado de baja o no habido → aviso ámbar.
- **Cambiar boleta por factura** (Comprobantes → "A factura"): nota de crédito de la boleta + factura por el mismo detalle; el pago y la caja no cambian. Anular después el cobro anula la factura (siempre el comprobante vigente).
- Con correo del comprador, el PSE (Mifact, Nubefact) le envía el PDF.

### Atenciones (10 nov)

- **Atenciones** = consultas e internamientos. El grooming se trabaja en su tablero; por dentro
  tiene su atención solo para guardar cargos y cobrar en caja (se cierra al entregar).
- Una consulta **abierta de un día anterior** es plata sin cobrar: se nombra en la lista y avisa en
  Inicio/campana (veterinario, recepción, administrador). El grooming sin entregar de días
  anteriores avisa aparte y lleva al tablero (recepción, groomer, administrador).
- El **contexto del paciente** (peso y atención anteriores, refuerzos vencidos) es historia clínica:
  caja no lo ve; el groomer solo ve sus servicios anteriores, sin vacunas.
- La consulta **se guarda sola**; cerrar guarda primero y muestra una revisión (no bloquea).
- **Indicaciones para el dueño** salen de lo guardado en la atención (diagnóstico, plan, receta,
  vacunas) en un clic: WhatsApp (enlace gratis; se corrige en WhatsApp antes de enviar) o impreso.
- **Historias clínicas** (Clínica): lista de pacientes para buscar por mascota, dueño, DNI,
  celular o N° de historia; abre la ficha de siempre. Activos / Inactivos (fallecidos y retirados,
  la historia se conserva). Las mascotas se crean en Clientes (todo paciente tiene dueño).
- **Historia completa imprimible** (ficha de la mascota → Historia completa): solo veterinario,
  recepción y administrador; sin grooming ni anuladas. Curva de peso en la ficha.

### Servicios y precios (18 nov)

- **Nombre con mayúscula inicial** (también productos y nombres de mascotas): «consulta general» → «Consulta general» al salir
  del campo y en el servidor; solo si empieza en minúscula, lo demás no cambia (4 dic).
- **La categoría decide dónde se cobra:** Grooming → solo tablero de Grooming; Laboratorio → «Pedir
  examen» (en la atención o Exámenes); Vacunación y Desparasitación → «Aplicar» en la atención;
  Hospitalización → alta (cobro por día); Examen directo → solo Venta de mostrador (sin consulta, 11 dic);
  el resto → Atención y Presupuestos (en Caja, solo «Otro»).
  *(Actualizado 28 nov: antes Laboratorio también se agregaba suelto en Atención y Caja.)*
- **Desactivar** un servicio o producto: deja de salir en cobros nuevos; lo cobrado no cambia y los
  presupuestos pendientes se cobran igual con su precio.
- El precio se copia al cobrar; subirlo después no cambia cobros ni presupuestos ya emitidos.

### Caja: descuento y textos claros (28 nov)

- **Descuento al cobrar (en soles):** en el cobro y en Venta de mostrador, «Descuento» abajo (junto al
  abono) → monto + motivo de un toque (Cliente frecuente, Campaña, Albergue o rescate, Ajuste de precio).
  Se ve «− S/ 20.00 · queda S/ 460.00» y el total dice «Incluye descuento». El sistema lo reparte en
  las líneas para la boleta.
- **Tope:** hasta el % de Configuración → Descuentos (10 % por defecto) lo da cualquiera; más, solo el
  administrador («Pasa del 10 % (máx. S/ 48.00)…»). Si ya abonó, el descuento sale de lo que falta.
  Todo queda en el reporte de Control (quién, cuánto y por qué).
- **Lista Por cobrar:** qué debe («Consulta general, Vacuna y 1 más»), «ya pagó · falta» si abonó, y la
  etiqueta «Venta de mostrador» cuando no hay atención detrás. Arriba: «Cobrado en esta caja»,
  «Promedio por cobro», «N clientes deben». Botón **«Salida de dinero»** (antes «Egreso»).
- **Cómo paga:** «Paga con dos medios (ej.: efectivo + Yape)» paga todo con dos medios; «Paga solo una
  parte (abono)» deja saldo.
- **Celular:** el nombre del cliente completo; el resumen se abre con «Ver resumen».
- **Qué se agrega en Caja:** solo productos de tienda y servicios de «Otro». Consulta, vacuna, examen,
  cirugía y hospitalización se registran en la atención (o Exámenes/Hospitalización) y llegan solos a
  Por cobrar; si se escriben en Caja, sale el aviso con **Ir a Atenciones**.
- **Laptop:** el cobro entra completo en pantallas de 1366×768 y 1280×720 (sin bajar para llegar a «Cobrar»).
### Atención: cada cosa en su lugar (28 nov)

- **Vacuna o desparasitación = un solo «Aplicar»:** qué se aplicó → **Aquí, en esta atención** →
  servicio que se cobra (con su precio) → **lote** de la lista del stock («Lote AR-422 · vence 09/2027 ·
  quedan 8»; arriba el que vence primero) → refuerzo → «Aplicar y cobrar S/ 45.00». Queda en el carné
  con el lote que de verdad salió, se programa el refuerzo, se cobra y sale ese lote del inventario.
- **Sin stock de la vacuna:** se aplica igual, el lote se escribe a mano y queda el faltante en Inventario.
- **«Sin cobro»** (campaña o incluida en otro servicio): solo carné. **«En otro lugar»**: antecedente
  con fecha y clínica, sin cobro.
- **Ya en la cuenta** (presupuesto aceptado cargado a la atención): «Aplicar» usa ese cobro, no cobra
  otra vez.
- **Anular la vacuna:** si su cobro no se pagó, se quita de la cuenta y la dosis vuelve al mismo lote;
  si ya se pagó, se queda (devolución con nota de crédito).
- **Examen = «Pedir examen»:** si en «Servicios y productos» se busca un examen, una vacuna o una
  desparasitación, no sale para agregarlo suelto: sale el aviso con el botón **Pedir examen** (con ese
  examen ya elegido) o **Aplicar**. Un examen que ya espera resultado sale «Ya está pedido» y no se
  puede pedir otra vez (después del resultado sí, para controles). Si el examen ya estaba en la cuenta
  sin pedido, el pedido usa ese cobro.
- **«Agregar a la cuenta (N)»** (antes «Registrar N cargos»); los avisos dicen «servicios o productos
  sin agregar».
- **Antes de cerrar, revisa** también: «X está en el carné sin cobro» y «X está en la cuenta pero no en
  el carné».
- **Tablet de pie:** la tarjeta Paciente en 2 columnas.

- **Usar plantilla / Recetas frecuentes (Atención):** en laptop y tablet acostada la ventana se ajusta al alto
  (lista, aviso «Ya escribiste en…» y vista previa sin quedar apretados); en tablet parada es más ancha; en
  PC grande y celular no cambia.
- **Costo:** «El costo viene: Con IGV / Sin IGV» en Agregar producto, Cargar stock y Registrar compra;
  se guarda sin IGV. La unidad SUNAT solo la ve el administrador.

### Inventario sin confusiones (27 nov)

Seguían productos con el stock en «Trae» (Alerdog «Unidad = 3», Giardia Pet «Tableta = 44») y
medicamentos con precio marcados como insumo (no salían al cobrar).

- **Inventario → aviso ámbar «N productos mal llenados» → Corregir productos.** Cada producto muestra
  lo que está mal, ya marcado para corregir: «Poner Trae = 1», «Se cuenta por» (Unidad → Frasco, solo
  si no tiene compras ni ventas) y «Se vende al cliente». «Corregir N y guardar» guarda todo junto.
- Si había un número en «Trae», al guardar se abre **Cargar stock** con esa cantidad ya puesta (primero
  en la lista): solo falta el vencimiento. Si el producto ya tenía stock, se revisa con «Conteo físico».
- **«¿Se le cobra al cliente?»** en Agregar producto y Editar: «Sí, se vende» (sale en Caja, atención y
  presupuestos) o «No, se gasta en la clínica» (insumo).
- **Editar producto:** «¿Cómo se cuenta el stock?» se puede cambiar mientras no tenga movimientos; la
  presentación «Unidad» pasa a llamarse «Frasco».
- **«Psicotrópico»** en todas las pantallas (ya no «controlado»): Libro de psicotrópicos, Recibir
  compra, Caja, Presupuestos, Atención.
- **Excel:** columnas con los nombres de la pantalla («Se cuenta por», «Trae», «Psicotrópico
  DIGEMID», «Stock que tienes», «Vencimiento (MM/AAAA)»); sin fila con Trae = 1 el producto no entra.
- **Recibir compra:** vencimiento 08/2027, como en las demás pantallas.

### Psicotrópicos y presentaciones guiadas (27 nov)

La clínica marcó "Controlado" en 12 de 13 medicamentos y puso el stock en "Trae" (Hemovitab: 192).

- **"Controlado" pasa a "Estupefaciente o psicotrópico (libro de DIGEMID)"** (insignia "Psicotrópico
  (DIGEMID)"). Está en "Más datos" (solo Medicamento) y **pide confirmar** al marcarlo ("Sí, es
  psicotrópico" / "No, cancelar"), con qué exige y qué no se marca.
- **Revisar psicotrópicos** (aviso rojo en Inventario): todos los marcados en una lista; se quitan los
  que no son de una vez ("Ninguno lo es", "Quitar N y guardar"). Quitarlo también deja de pedir receta.
  En "Cargar stock" la casilla solo aparece para quitarlo.
- **Presentaciones guiadas:** la primera fila es la unidad suelta ("1 · es la unidad", no se escribe);
  botones "También se vende por: + Blíster, + Caja, + Otra"; al escribir cuánto trae, el nombre se arma
  ("Caja x 30"); debajo "1 Caja x 30 = 30 tabletas · S/ 2.67 cada tableta" y aviso si sale más caro que
  suelto. Las filas vacías se quitan solas; el error dice qué falta.
- **Aviso** si tiene precio y está marcado como insumo (no aparecerá al cobrar).
- **Ficha: "Revisa este producto"** con "Corregir" cuando ninguna presentación trae 1 (señala la que
  se llama como la unidad, p. ej. "Tableta x1 trae 192") o hay precio en un insumo.

### Inventario: textos que se entienden (27 nov)

Las mismas palabras en todas las pantallas del inventario:

- **Lote:** dice por qué. "Obligatorio: el lote va en el carné de vacunación" (vacunas), "Obligatorio:
  DIGEMID pide el lote de los controlados" (controlados) u "Opcional: anótalo si la caja lo trae".
- **Controlado:** "Solo estupefacientes y psicotrópicos (ketamina, tramadol, diazepam, fenobarbital)…
  Si no es uno de estos, no lo marques".
- **"No se vende: se gasta en la clínica (insumo)"** en vez de "uso interno": no aparece al cobrar; su
  stock baja con "Insumos usados" en la atención, un servicio que lo usa o "Registrar salida". La salida
  "Uso interno" pasa a **"Usado en la clínica"** (eran dos cosas distintas con el mismo nombre).
- **"Trae (tabletas)"** en vez de "Equivalencia"; **"¿Cómo se cuenta el stock?"** en vez de "Unidad mínima".
- **Costo** = lo que pagaste, sin IGV; **precio** = lo que paga el cliente, con IGV.
- **Vence 08/2027** también en "Registrar compra" (antes calendario).
- "Cargar stock" explica cada columna arriba de la tabla.
- **Aviso de stock bajo:** "Avísame cuando queden pocas" (opcional): con 20, al quedar 20 o menos sale en
  «Con stock bajo» (Inventario e Inicio); vacío no avisa.

### Cargar stock de varios productos (27 nov)

Para los productos que ya se crearon sin stock (la clínica los agregó antes de tener "stock inicial").

- **Inventario → Cargar stock** (o el aviso "24 productos sin stock · Cargar stock"). Admin y
  veterinario.
- Tabla con los productos activos sin stock (buscador y categoría). Por fila: cantidad +
  presentación (la más grande por defecto), vence 08/2027, lote (obligatorio solo vacunas y
  controlados), costo opcional, y **"Controlado"** (solo Medicamento) para corregir los marcados por
  error en la misma pasada.
- Las filas vacías no se tocan. **"Guardar stock (N)"**: se revisan todas; si una está mal se marca
  en rojo y **no entra nada** hasta corregirla. Al guardar, esas filas salen de la tabla.
- Si solo se cambia "Controlado" (sin cantidad), se guarda ese cambio.
- Hasta 300 a la vista; con más, guardar y volver a abrir.

### Agregar producto con su stock (27 nov)

Pedido de la clínica (cargando su inventario por primera vez): llenar productos y stock sin vueltas.

- **Una sola pantalla:** producto, presentaciones y **stock inicial (opcional)**: cantidad en una
  presentación, **vence como en la caja (08/2027 → se guarda el último día del mes; acepta 08/27 y la
  fecha completa)**, lote y costo. Se guarda todo junto: si el stock está mal, no se crea nada.
  Cantidad vacía o **0** = se crea sin stock (llega después por Compras o Cargar stock).
- **Sigue en la pantalla:** "Meloxicam agregado con 200 tabletas", el formulario se limpia (se quedan
  categoría y unidad) y arriba queda **"Agregados ahora"** con enlace a cada uno.
- **Unidad mínima: unidad / tableta / caja / frasco** (se vende entero). ml y g quedan solo para los
  productos que ya los usaban; el Excel acepta "caja" y "frasco".
- **La categoría decide si vence** (Accesorio no; lo demás sí) y se muestra en una nota con "Cambiar"
  para casos raros. "Medicamento controlado" solo aparece en Medicamento.
- **"Es de uso interno (no se vende)"** reemplaza a "Se cobra al cliente": siempre desmarcado (salvo
  Insumo). También en Editar producto.
- **Lote obligatorio solo en vacunas y controlados**, en todas partes (alta, Registrar compra, Recibir
  compra, Excel). Lo demás que vence: basta el vencimiento.
- **Aviso de repetido:** "Ya existe Meloxicam 1 mg (90 tabletas)… Abrir" (avisa, no bloquea).
- Botón y título **"Agregar producto"**; enlace "¿Muchos productos? Súbelos con Excel".

### Inventario: decimales y mensajes claros (27 nov)

- **Decimales permitidos:** precio de venta 2 (ej.: 0.83), equivalencia, cantidades y stock mínimo 3,
  costo de compra 4 (ej.: 21.6667). Se avisa **en el campo** al escribir, antes de guardar.
- Si igual llega un error de una lista, dice cuál fila: "Presentación 1: el precio…", "Línea 3: …"
  (antes "presentations.0.El precio…").
- **Controlado = pide receta** también en el servidor (no solo en la pantalla).

### Plantillas clínicas (18 nov)

- **Receta frecuente:** cada medicamento se busca en el inventario. Ligado + "Entregar y cobrar" →
  al usarla en la receta se entrega y se cobra (cantidad guardada). Escrito a mano → receta externa.
- Si el producto se desactiva después, al usar la plantilla queda para farmacia (y se avisa).

### Plantillas clínicas: uso rápido en la Atención (27 nov)

- **Página Plantillas:** cada tarjeta muestra todo lo que escribe (Motivo y S·O·A·P, o los
  medicamentos con dosis completa y "Del inventario"/"Externa"), los ___ resaltados y "N datos por
  llenar". Toda la tarjeta abre la plantilla; **Eliminar** (con confirmación) y **Duplicar** (abre una
  copia sin guardar, "Nombre (copia)") están dentro. Con muchas: 12 más usadas + "Ver 12 más"; buscar
  muestra todas.
- **Usar plantilla (consulta) / Ver todas (recetas):** lista a la izquierda y vista previa a la derecha
  (PC y tablet acostada); en celular y tablet parada, lista → vista previa → "Todas las plantillas".
  En PC la más usada ya está elegida. Busca en todo el texto; la vista previa sigue a los resultados.
- **Solo pregunta si pisa algo escrito:** "Ya escribiste en Motivo y Anamnesis" → **Dejar lo mío**
  (por defecto: solo llena lo vacío) o **Usar la plantilla** (borra lo escrito en esos campos). Con la
  consulta vacía no pregunta.
- **Datos por llenar (___):** al aplicar, el cursor queda en el primero, seleccionado. Aviso bajo la
  consulta con **Siguiente ___** (salta al próximo desde donde se escribe; desaparece al completar).
  No bloquea: al **cerrar la atención** se recuerda con "Completar". La consulta se guarda sola.
- **Recetas frecuentes no duplican:** si un medicamento ya está en la receta no se repite (un toque de
  más tampoco); se avisa.

### Facturación protegida (18 nov)

- **Configurar facturación, token y RUC (con PSE activo): solo soporte técnico.** Desde el 21 nov el
  dueño ya no ve la configuración ni el token (ni la pantalla, ni el botón "Configurar"); si la
  facturación se detiene, se le pide avisar a soporte. Soporte pega el token nuevo en "Actualizar token".
- Token vencido o pago a Mifact atrasado: la campana lo dice claro; el cobro sigue y los comprobantes
  esperan. Arreglado, **Reintentar todos** en Comprobantes.
- **IGV de productos:** solo el administrador lo cambia.

### Cobro en caja (17 nov)

- **Medios de pago:** uno por defecto; "Dividir el pago" para 2 o 3 medios (el resto se calcula solo).
  Cada medio va una vez. Pagar menos que lo seleccionado deja saldo, como siempre.
- **Efectivo: siempre se anota lo recibido** (botón "Exacto" o billetes rápidos) para que el vuelto
  y el arqueo cuadren.
- **Código de Yape/Plin/transferencia opcional.** El control es al **cerrar caja**: "Revisa en tus
  apps" muestra el total y los pagos sin código de cada medio para cuadrarlo con el celular/POS/banco.
- Anular un cobro dividido devuelve cada parte por su medio (sin cambios).

### Recepción y consultas (21 nov)

- La consulta queda a nombre de quien la abre: **recepción no ve "Atender"** en consultas (cola ni ficha
  del cliente) y el servidor responde 403. Recepción pone en la cola / "En espera"; el veterinario la abre.
  El ingreso de grooming sí lo hace recepción.
- Tablet acostada (1024–1279 px): menú con íconos; táctil: botones de 44 px.

### Atenciones: lista más clara (23 nov)

- **Cobro en la fila:** mientras la atención sigue abierta dice **"Lleva S/ …"** (todavía no se cobra);
  cerrada con saldo, **"Por cobrar S/ …"**; pagada, "Pagada · S/ …".
- Un internamiento cerrado lleva su etiqueta **Internamiento** (abierto ya decía "Internado").
- "Abiertas" muestra cuántas hay (todas las abiertas, sin los filtros de búsqueda).
- Celular: el estado y el cobro van en su propia línea; ya no se corta quién atendió ni la hora.
  Tablet: el buscador va a todo el ancho.
- Accesibilidad: los filtros de estado son botones con `aria-pressed` (no pestañas sin panel), 44 px
  de alto en celular.

### Historias clínicas: encabezado y arreglos (23 nov)

- **Encabezado:** la mascota, **su dueño con enlace a la ficha** y su celular, y la **próxima cita**.
  Acción principal: **Atender** (veterinario/administrador; si ya tenía una atención abierta, la continúa)
  o **A la cola** (recepción, con motivo y urgencia). Al lado: Agendar, Historia completa y **⋯**
  (Presupuesto, Ingreso a grooming, Imprimir carnet de vacunas).
- En tablet vertical y celular los datos van arriba y los botones en una fila debajo (antes el nombre
  se cortaba letra por letra en tablet).
- **Atenciones:** solo las médicas (consultas e internamientos, con su etiqueta); los baños están en
  Grooming, como en la historia completa para imprimir. Antes un internamiento decía "Consulta".
- **Vacunas:** resumen arriba: "Vencido: …" (en rojo) o "Próximo refuerzo: …", contando solo la
  última dosis de cada vacuna.
- "Archivos y consentimientos" va antes de Grooming.
- Pruebas en el navegador: al terminar se desactivan los clientes, mascotas, servicios y usuarios de
  prueba ("E2E", "Dra. Prueba", "Groomer Prueba"); no se acumulan en la demo.

### Clientes: ficha más rápida (23 nov)

- **Barra fija:** al bajar por la ficha, arriba queda el nombre, el documento, lo que debe, Llamar,
  WhatsApp y "+ Mascota".
- **Mascotas:** la tarjeta de siempre, más la **próxima cita** y los botones de acción. Veterinario y
  administrador: Atender · A la cola · ⋯ (Agendar cita, Ingreso a grooming, Editar mascota). Recepción:
  A la cola · Agendar · ⋯ (Ingreso a grooming, Editar mascota). "Agendar" abre Nueva cita con la mascota puesta.
- **Desde 4 mascotas:** "Buscar mascota" y filtros (Todas, por especie, Con alerta); las tarjetas no cambian.
- **"Última visita"** cuenta la atención más reciente (abierta o cerrada, no las anuladas) o el último
  paso por la cola. Antes una atención abierta con "Atender" no aparecía.
- **Cuenta:** si una mascota sigue en atención, avisa que eso se cobra cuando el médico la cierre.
- **Atenciones:** las 5 últimas, filtro por mascota y "Ver las N".
- **Celular:** cuenta, mascotas y atenciones primero; contacto, autorizados, portal y protección de datos al final.
- **Nuevo cliente:** con DNI (o RUC) el nombre se llena solo (lo que ya tiene la clínica o APISPERU,
  el mismo token de Facturación; sin token, sin cupo o sin internet se escribe a mano). No pisa lo
  escrito a mano. Si el celular ya es de otro cliente, avisa con su ficha; no bloquea (puede ser un familiar).
  Al guardar se queda en la pantalla para registrar otro: «Registrados ahora (N)» arriba (con «En cola»),
  formulario limpio (DNI y cursor en el número) y «Terminar».
  «El cliente autoriza el uso de sus datos» viene marcada: se le pregunta y se desmarca si no autoriza
  (desmarcada no registra). Promociones: opcional, sin marcar.
- **Editar cliente:** la factura se agrega con "+ Agregar RUC para facturas"; el RUC trae la razón social
  y la dirección en una tarjeta. El nombre del cliente no cambia.
  El DNI/RUC del cliente busca como en Nuevo cliente (al cambiarlo o al borrar el nombre): llena el nombre
  si está vacío, si ya hay otro ofrece "Usar «…»", y si el documento es de otro cliente avisa y no guarda.
- La consulta de DNI/RUC también la puede usar el veterinario (registra clientes).
- Lista: hasta 3 mascotas y "+N". La deuda no va en la lista (se ve en la ficha y en Caja).

### Agenda: vista semana (22 nov)

- **Día | Semana** en la barra de la agenda; la agenda recuerda la última vista elegida (y `?vista=semana` en el enlace).
- En Semana, una pestaña por médico (con sus citas de la semana) y **Todo el equipo**. El veterinario
  o groomer entra a **su** semana; recepción y administración, a todo el equipo.
- **Un médico:** 7 columnas por hora con hora, mascota, motivo y cliente; clic en un hueco agenda ahí con ese médico.
  Los días cerrados (horario de Clínica) van sombreados.
- **Todo el equipo:** una fila por médico, hasta 3 citas por día y "+N más" (abre ese día del médico);
  en un día libre, "+ Agendar" con médico y día puestos. Clic en la cabecera de un día abre la vista Día.
- **Celular:** la semana como lista por día de la pestaña elegida, con "Agendar" en los días libres.
- **Nueva cita** propone la **primera hora libre** del médico que se está mirando (dentro del horario y desde ahora si es hoy).
- "Por confirmar" en celular se abre como hoja desde abajo; en Semana lista las de la semana (de hoy en adelante) con su día.
- El detalle de una cita ofrece "Llegó" solo si la cita es de hoy, y el WhatsApp dice el día de la cita (no el que se mira).

### Agenda (19 nov)

- La grilla usa el **horario de atención** de Clínica: empieza a la apertura, sombrea lo cerrado
  (o el día entero si no se atiende) y atenúa lo que ya pasó. Una cita fuera de horario se puede
  agendar igual (la grilla se amplía); el sombreado es solo una guía.
- Al pasar el mouse se ve dónde caería la cita nueva; clic para agendar con ese profesional.
- El calendario del mes marca los días con citas (punto azul) y con citas por confirmar (ámbar).
- "Por confirmar" (botón ámbar del encabezado, solo si hay) lista las citas del día sin confirmar con WhatsApp y Confirmar; también al pasar el mouse por la cita. "Lo que sigue" va sobre la línea de la hora actual (solo hoy).

### Insumos: no se cobran aparte (19 nov)

- Cada producto dice si **se cobra al cliente**. Los insumos (jeringas, guantes, gasas) no: no salen
  al cobrar (Atención, Caja, Presupuestos) y el servidor lo rechaza.
- Se descuentan así: **con el servicio** ("Insumos que usa" en Servicios y precios) o como
  **"Insumos usados (sin cobrar)"** en la Atención (uso interno anotado a la mascota).
- Si la clínica vende un insumo (p. ej. jeringas para casa), enciende "Se cobra al cliente" en ese
  producto, idealmente con precio por unidad, no por caja.

### Agregar a la cola (19 nov)

- Buscar por nombre, DNI, celular o mascota: cada **dueño** con su DNI y celular y debajo **todas sus
  mascotas** (especie, sexo, edad y raza); lo buscado en negrita.
- **Agresivo** y **Alergias** se ven antes de elegir y en el resumen (con la nota de manejo). La
  búsqueda no muestra el detalle de las alergias: eso queda en la historia (caja no la ve).
- Enter elige si hay una sola mascota posible; sin resultados, "Registrar cliente nuevo" llega con
  lo escrito y desde ahí se puede registrar y poner en cola.
- El mismo buscador (`app-pet-picker`) se usa en Nueva cita, ingreso a Grooming, Presupuestos y uso
  de controlados: un cambio ahí se ve en todos.

### Avisos de servicio (21 nov)

- Orden: facturación detenida → rojos (cupo agotado, algo vence en ≤ 7 días o ya venció) → ámbar (cupo al 80 %, vence en ≤ 30 días, token de Mifact con 5 meses o más).
- Los datos los pone soporte en Facturación → "Plan y vencimientos". Vacío = no se vigila.
- Solo soporte técnico (el dueño no los ve). Al actualizar el token se reinicia la cuenta de los 5 meses.

### Facturación vigilada (19 nov)

- El servidor revisa la conexión con el PSE 4 veces al día (y cada envío): token malo o servicio
  cortado → **banner rojo** a administrador, caja y recepción (veterinario y groomer no) y un solo
  aviso en la campana. Se sigue cobrando; los comprobantes esperan en cola.
- Al arreglarse (token nuevo, pago, vuelve la red) **se reenvían solos** los detenidos por esas
  causas; nunca los rechazados por SUNAT.
- "Sin conexión" (ámbar, se oculta hasta mañana) solo tras 3 revisiones seguidas sin respuesta.
- Comprobante sin aceptar pasado un día → aviso al administrador que no se borra a medianoche
  (filtro **Sin aceptar hace más de 1 día**).
- Los banners del sistema salen en un solo lugar, arriba del contenido: el más grave primero.

### Movilidad: recojo y entrega (24 nov)

- **Consulta o grooming**, con el mismo campo: Lo trae y lo recoge · Lo recogemos · Lo llevamos ·
  Recojo y entrega, la **dirección** (viene la del dueño) y el **precio que pone recepción según su
  criterio** (viene el último que pagó ese dueño; vacío = sin cobro; tope S/ 500 por error de tipeo).
  No hay tarifas ni zonas: decidido con el cliente.
- **Dónde se marca:** en **Nueva cita** (pasa a la cola al tocar "Llegó"), en **Agregar a la cola**
  (consulta) y en el **Nuevo ingreso** de grooming (desde la cola trae lo de la cita).
- **Cobro:** una línea "Movilidad · Recojo y entrega" con IGV, en el mismo comprobante. En consulta
  entra a la cuenta al ponerlo en la cola (la atención la abre el veterinario; no bloquea cancelar
  ni cerrar la atención). En grooming, dentro de su cuenta. "Movilidad" es un servicio interno: no
  sale en Servicios ni se agrega a mano.
- **Cambiar el precio:** en Caja (lápiz en la línea) mientras no se haya cobrado nada; queda en la
  bitácora. Cobrada, con nota de crédito como todo.
- **Cancelar después de ir a recogerlo:** casilla **"Cobrar la movilidad igual"** al sacar de la
  cola o cancelar el grooming (desmarcada). Marcada, solo esa línea queda en la cuenta del cliente.
- **Llevarlo a casa:** grooming usa "Entregar" del tablero. En consulta, al terminar la cola muestra
  **"N por llevar a casa"** y "Falta llevarlo a casa" con **"Entregado en casa"** (guarda quién y a
  qué hora). Si quedó **internado**, la hoja de internamiento lo recuerda y se marca al darle de alta.
- **Lo trajo y ya no puede volver ("llévenlo"):** la movilidad se agrega o cambia después. En
  grooming, en el detalle del tablero ("Agregar"/"Cambiar", recepción y administrador) mientras no
  se entregue. En consulta, desde la tarjeta de la cola (⋯ → Movilidad) mientras no se termine. En
  Terminados ya no se agrega (26 nov: el botón "Llevar a casa" en cada fila parecía un estado y
  confundía). La línea entra a la cuenta y se cobra en Caja.
- WhatsApp de "listo" ya dice "En breve salimos a dejarlo(a)" y el total incluye la movilidad.

### Grooming: cliente nuevo sin salir y tamaño sin trampa (2 dic)
- **Cliente que no está registrado**, en el ingreso, la cola, una cita o un presupuesto:
  1. Se busca y sale «No encontramos a…».
  2. **Registrar cliente nuevo** abre una ventana con documento (obligatorio, o «Sin documento»), nombres, celular y la mascota (nombre, especie, raza, peso).
  3. «Guardar y elegir a …» deja la mascota elegida y se sigue donde se estaba.
  - Si el documento ya existe, avisa y **Buscarlo** lo busca para elegir su mascota.
  - Solo administrador, veterinario y recepción registran clientes.
- **Tamaño:** al elegir la mascota se marca por su peso o por su último grooming, y dice por qué. Sin dato no se marca nada y hay que elegirlo antes de registrar.
- **Se marcó mal:** en el detalle, **Cambiar tamaño** (administrador y recepción) recalcula los servicios sin pagar. Con un pago hecho no se cambia.
- **Detalle:** el botón principal es el siguiente paso («Pasar a Corte ›»); «O saltar a:» para saltar uno; «Agregar movilidad».
- **Tablet de pie y celular:** el total y «Registrar ingreso» quedan fijos abajo.
- No se agregan servicios desde el detalle (se decidió no hacerlo): si hace falta, «Ver atención» → Servicios y productos.

### Grooming: tablero más ágil (26 nov)
- **"Pasar a" salta el paso que no se pidió:** solo baño → de Baño a **Listo**; solo corte/uñas/oídos →
  de En espera a **Corte**. Se decide por el nombre del servicio (con "baño" = Baño; lo demás = Corte;
  la movilidad no cuenta). Arrastrando se puede ir a cualquier paso hacia adelante, como antes.
- **Nuevo ingreso:** el cursor ya está en el buscador de la mascota. Entrando directo, al registrar se
  queda para la siguiente: «Ingresados ahora (N)» (mascota · tamaño · total, «Ver en tablero»), se limpia
  todo menos el groomer y «Cancelar» pasa a «Terminar». Desde la cola, una cita o la ficha vuelve al tablero.
- **Tablet acostada (1024–1279 px):** las columnas vacías quedan como franjas delgadas; al arrastrar una
  tarjeta vuelven a su ancho para soltarla. Desde 1280 px, 4 columnas iguales.
- Tarjeta: raza y **dueño en su propia línea**. Botones de 44 px en tablet y celular.
- Detalle: solo los pasos posibles; abajo **Cancelar servicio** (rojo, a la izquierda) y a la derecha
  Constancia, Ver atención y Entregar, sin partirse.
- Pendiente (Excel): si el groomer ve los montos del día.

### Cola de hoy: tarjetas más simples (26 nov)
- Cada tarjeta: botón principal (**Atender** / **Ingreso** / **Continuar atención**) + **Pasar a espera**
  (antes "Esperar") + menú **⋯** con Marcar/Quitar urgencia, Movilidad (consulta) y Sacar de la cola…
  (en rojo, pide confirmar y si se cobra la movilidad). La marca "Urgente" sigue a la vista.
- **Recepción** no abre consultas: en "En atención" ve **"Con Dra. …"** en vez de "Continuar atención".
- En atención **más de 2 horas**: etiqueta ámbar "Abierta hace N h" (cerrarla o pasarla a caja).
- Celular: la pestaña de terminados se llama **Terminados**; el botón ⋯ mide 44 px.
- Pendiente (Excel de secciones por usuario): si el groomer deja de ver "Cola de hoy".

### ¿Olvidaste tu contraseña? (25 nov)
- En la pantalla de ingreso, si el servidor tiene correo configurado (`SMTP_USER`/`SMTP_PASS`, Gmail de la clínica con contraseña de aplicación). Sin correo, sigue el texto "Pídele al administrador…".
- El usuario escribe su correo → recibe un enlace (`/recuperar?token=…`) que vale **30 minutos** y sirve **una sola vez**; máximo 3 pedidos por hora y cuenta. La pantalla responde lo mismo exista o no el correo.
- Al crear la clave nueva: se desbloquea la cuenta, deja de ser temporal y se cierran sus sesiones en otros equipos. Queda en Actividad ("Pidió recuperar…", "Creó una contraseña nueva…").
- Solo cuentas activas de clínicas activas. En la base se guarda solo el hash del enlace.
- Respaldo si el correo no llega: el otro administrador (o soporte) le restablece la clave desde Usuarios (⋯ → Restablecer contraseña).

### Hospitalización: revisión (27 nov)
- **Quién hace qué:** el veterinario (o administrador) interna, indica, suspende y da de alta; recepción (practicantes) registra dosis, signos y notas.
- **Tablero:** una franja "N internados · N dosis atrasadas · N toca ahora" (la de atrasadas lleva al paciente). Cada tarjeta: nombre, especie y peso, dueño, motivo, lo que toca y **Registrar** (abre directo la dosis atrasada más antigua o la que toca: `?registrar=1`).
- **Sin jaula:** ya no se pide ni se muestra (el dato queda guardado por si una clínica lo pide).
- **Hoja:** las horas se acomodan en filas (sin desplazar de costado; nada queda cortado). Con muchas horas (cada 1–2 h) se ven las 3 últimas pasadas y "+N antes". Las pendientes muestran solo la hora; con texto solo Dada, Atrasada, Toca ahora y Omitida. "Qué significa cada color" abre la leyenda. Cada indicación con ícono de su tipo.
- **Registrar dosis:** "Se dio a las" (por defecto ahora; si se registra tarde, se pone la hora real; no futura ni de más de 24 h). Si la hora queda en el futuro se toma la de ayer (registro pasada la medianoche).
- **Suspender** pide confirmación (no se deshace; para volver a darla, nueva indicación).
- **Evolución** muestra por defecto **Notas y signos** (las dosis ya están en la hoja; filtros Dosis y Todo).
- **Celular/tablet de pie:** Signos vitales antes de Evolución; en tablet de pie el gráfico va al lado de los datos.
- **Cobro flexible** (sirve para paquete por día, día + lo caro aparte o todo detallado):
  - Nueva indicación → **Cobrar aparte (opcional)**: un servicio o un producto en una presentación del inventario. No: estancia (se elige al alta), grooming ni controlados (esos van en Atención y cuenta con su receta).
  - **Dar de alta → Cobro:** la **estancia es obligatoria de elegir**, con las opciones a la vista ("No cobrar · incluida en la cirugía o en el paquete" o cada servicio por día; al elegirlo aparecen sus días: evita el cobro doble en una cirugía corta). **Se cobra aparte:** cada indicación con cobro propone las dosis dadas menos lo ya cargado a mano en la cuenta ("ya en la cuenta ×N"); se marca/desmarca y se corrige la cantidad (ej. el suero por frasco). Lo que no tiene cobro aparte sale como "incluido en el día". Total antes de confirmar.
  - Los cargos se crean al confirmar el alta, en la misma operación (o todo o nada), con su stock (FEFO y faltante como cualquier cargo).
- **Alta voluntaria** (el dueño lo retira antes del alta médica): queda como alta marcada "Alta voluntaria", con el motivo en las indicaciones; la mascota sigue activa y con sus recordatorios.
- **Receta:** si la atención aún no tiene receta, el alta avisa "hazla antes del alta" (después la atención se cierra) con el enlace.

### Usuarios y Refuerzos: acciones de cada fila (26 nov)
- **Usuarios:** en cada fila queda a la vista solo **Editar** (lápiz). **Restablecer contraseña** y **Desactivar usuario…** (en rojo, pide confirmación) van en el menú ⋯; cerca del borde de abajo el menú se abre hacia arriba; Escape lo cierra y el foco vuelve al ⋯. Un usuario inactivo muestra **Activar** a la vista. Uno mismo no tiene ⋯ (no puede desactivarse).
- Usuario inactivo: fila con fondo gris y etiqueta "Inactivo" (antes se atenuaba toda la fila y el texto no se leía bien).
- **Refuerzos:** tras avisar, el botón dice **"Avisar de nuevo"** (antes "Otra vez").
- Regla para todas las listas: un botón lleva verbo y se ve como botón; un estado es una etiqueta de color. En la fila solo la acción principal; lo de poco uso va en ⋯ o en el detalle.

### Actividad (25 nov)
- Solo el administrador. Arriba, **Para revisar · últimos 7 días** por grupo (cierres con diferencia, anulaciones, precios, stock, accesos fallidos, facturación, usuarios o datos); cada tarjeta filtra.
- Filtros: área (botones), persona y período (Todo, Hoy, 7 días, 30 días, Fechas). Quedan en la dirección (`?area=`, `?importantes=1`, `?grupo=`, `?periodo=`, `?desde=&hasta=`).
- 3 o más acciones iguales seguidas de la misma persona se juntan en una fila que se abre.
- **Lo que hace soporte (Uywa) no se muestra** a la clínica (Actividad ni Control), decidido el 25 nov; queda guardado en la base por si hay un reclamo. El token nunca se guarda en la bitácora. Nadie puede borrar ni editar la bitácora.
- En producción, `TRUST_PROXY=true` para que la "conexión" (IP) sea la real y no la del proxy.

### Reportes: más datos y gráficos (25 nov)
- **Cuatro pestañas** (solo administrador): Ventas, Margen, Inventario y **Control** (descuentos, anulaciones, cierres con diferencia, mermas, quién hizo qué y cambios de precio). El período va en la dirección (`?periodo=hoy|7-dias|30-dias|este-mes|mes-pasado|12-meses|este-ano|ano-pasado` o `?desde=&hasta=`) y se mantiene al cambiar de pestaña.
- **Período hasta 2 años.** Si las fechas pasan de 2 años o quedan al revés, sale un aviso en ámbar (no rojo) con el arreglo en un botón ("Usar los últimos 2 años", "Intercambiar fechas"); Aplicar se activa solo con fechas válidas.
- **Agrupación automática:** por hora (1 día), por día (hasta 31), por semana (hasta 92, desde el lunes) y por mes. Así un año no muestra 365 barras.
- **Comparación justa:** mes en curso contra los mismos días del mes anterior; año en curso contra los mismos días del año anterior; cualquier otro rango contra el mismo largo justo antes. Si el período incluye hoy, el anterior se corta a la misma hora.
- **Ventas:** total con 4 indicadores, frases que resumen el período, gráfico de ventas (o tabla), categorías, medios de pago y comprobantes, horas con más ventas, especies, equipo, lo más vendido, clientes nuevos y mejores clientes, "Te deben hoy" (por antigüedad), movilidad, últimos 12 meses y refuerzos vencidos.
- **Margen:** margen por período (con % de margen), servicios contra productos, mapa de rentabilidad, por categoría, **precios a revisar** (menos de 25 % o a pérdida), lo que no tiene costo, cuánto restaron los descuentos y el detalle con búsqueda y orden.
- **Inventario:** valor por categoría, qué vence por semana, compras contra salidas (6 meses), para cuántos días alcanza, por reponer, sin movimiento y lotes con qué hacer. Las tarjetas llevan a Inventario ya filtrado. **Cuenta los productos desactivados que aún tienen stock** (con aviso).
- **Gráficos** con ECharts (se carga solo al abrir Reportes); cada uno tiene nombre para lector de pantalla y respeta "reducir movimiento". Celular, tablet (parada y acostada), laptop 1280 y PC: tarjetas y tablas se reacomodan según el ancho del recuadro, no de la pantalla.
- **Listas largas:** cada tarjeta muestra un tope (5–8) y "Ver todos" abre un modal; nada estira la tarjeta. **Clientes nuevos** = atendidos por primera vez; **volvió** = vinieron 2 días o más. Si el período anterior no tiene datos se dice una vez junto a las fechas.
- Servidor: `GET /reports/control`; ventas, margen e inventario devuelven series, comparación y los datos nuevos. Ya no hay Excel de reportes (404).

### Inventario: revisión completa (23 nov)

- **Las 4 tarjetas filtran cada una lo suyo:** Lotes vencidos · Vencen en 30 días · Vencen en 31 a
  60 días · Stock bajo. Con un filtro de vencimiento la lista va **del que vence antes al último**.
- **Activos / Inactivos** (solo admin y veterinario): un producto desactivado se encuentra y se
  reactiva desde su ficha. Recepción y caja solo ven activos.
- **Total en la unidad mínima** debajo de las cajas ("2 cajas · 200 tabletas") en la lista y en la
  ficha ("= 200 tabletas"); "Hay …" en Registrar salida (según el lote elegido) y la diferencia en
  Conteo físico antes de guardar.
- **Kardex:** la venta dice comprobante y cliente ("Venta · B001-… · cliente"), no repite el producto.
- **Compra rápida** (desde la ficha) se queda, decidido: si se escribe un comprobante, avisa que la
  factura completa va en Compras para que salga en el Excel del contador.
- **"Con receta" se quitó** de la pantalla (no hacía nada). Los controlados siguen pidiendo receta
  retenida como antes.
- Unidad SUNAT al editar: lista (NIU, caja, blíster…) en vez de texto libre.
- Las pestañas Productos · Compras · Proveedores siguen marcadas con un filtro puesto.

### Carga inicial del inventario (18 nov)

- Inventario → **Importar Excel**: plantilla → subir → revisar → importar. Nunca sobrescribe; repetir
  el archivo no duplica. Un producto con una fila mala no entra.
- **Dos lotes:** se repite la fila de la presentación con el otro lote (misma equivalencia).
- **Lote** obligatorio solo en vacunas y controlados; lo demás que vence, solo el vencimiento.
- Columnas opcionales **IGV** (Gravado por defecto) y **Código de barras** (no repetido).
- Acepta "Medicamentos", "Vacunas", "Unid.", "Tabs", etc. El proveedor queda en la lista de Proveedores.
- **Avisos** que no bloquean: sin precio, sin costo, vence en 30 días o menos.
- Después de importar, corregir con "Ajuste por conteo" o editando el producto, no reimportando.

### Atención: recepción y contexto del paciente (22 nov)

- **Consulta:** recepción registra motivo y triaje (peso, temperatura); lo clínico (SOAP, notas,
  diagnóstico) y **cerrar** son del veterinario o el administrador (servidor: 403). Grooming: recepción
  sigue con sus notas; se cierra al entregar desde el tablero.
- Tarjeta "Paciente": peso anterior, **última consulta** (consulta u hospitalización; el groomer, su
  último grooming) y refuerzos vencidos. En celular y tablet de pie va arriba.
- Peso más del doble o menos de la mitad del anterior: aviso ámbar, sin bloquear.
- Receta con entrega en la clínica: cantidad = dosis × tomas al día × días, en la presentación más chica.

### Cobro con productos agregados y factura compacta (22 nov)

- En **Cobrar** se puede agregar lo que el cliente lleva además de la atención (cama, medicamento):
  se crean los cargos y se cobran en la misma transacción y el mismo comprobante. Lo agregado se paga
  primero y completo (el abono solo aplica a los cargos). Controlados: solo en la atención, con receta.
- **Anular** un cobro con productos vendidos en caja (sin atención): "¿Devolvió los productos?" → sí:
  cargo quitado y stock de vuelta; no: el cargo queda pendiente. Los cargos de atenciones siempre
  vuelven a pendientes (sin cambios).
- **Factura:** RUC → tarjeta con razón social y dirección (SUNAT/clínica); razón social de SUNAT no
  editable; sin resultado, se escribe; correo opcional detrás de un enlace.

### Caja tipo POS (22 nov)

- **Venta de mostrador y Cobrar** comparten el panel derecho: total → comprobante (pestañas) →
  RUC/DNI si hace falta → cómo paga y recibido → **Cobrar** fijo abajo (Ctrl+Enter). Laptop y tablet
  acostada: lista a la izquierda con su propio desplazamiento. Tablet de pie / celular: una columna y
  Cobrar fijo abajo.
- **Venta:** F2 al buscador, Enter agrega; aviso de stock por línea ("Quedan N", "Solo hay N", "Sin
  stock registrado"); sin ítems, Cobrar desactivado. **Cobrar:** "N de M cargos", "Marcar todo", abono.
- Los errores del pago se muestran bajo "Recibido"; los del comprador, en su campo.

### Caja: cobrar en menos pasos (22 nov)

- **Por cobrar:** "De hoy" arriba (el último en terminar primero: quien está en el mostrador) y
  "Saldos anteriores" debajo (del más antiguo al reciente). Se actualiza solo cada 30 s y al volver
  a la pestaña; nunca con un modal abierto.
- **Cobro** (laptop y tablet acostada, en dos columnas, sin bajar): qué paga y comprobante a la
  izquierda; cómo paga, "Recibido" con montos rápidos y vuelto a la derecha. Normal = 3 toques:
  Cobrar → Exacto → Cobrar S/ …
- **Abono:** el monto se edita solo con "Paga solo una parte (abono)"; "Paga todo" lo devuelve.
- **Venta de mostrador:** Enter agrega el primer resultado, ↑/↓ eligen, Esc limpia. Lector de
  código de barras: agrega la presentación con ese código apenas llega el resultado.
- **Ticket:** caja/recepción ven "Para anular este cobro, pídelo al administrador".

### Caja del día y cierre (18 nov)

- **Egresos:** nunca mayores al efectivo del cajón (lo valida el servidor). El modal muestra
  "Efectivo disponible" y motivos rápidos; si el dueño se lleva plata → **"Retiro del dueño"**.
- **Una caja por día:** si sigue abierta de otro día, aviso "Esta caja es del 12 nov. (hace N días):
  ciérrala y abre la de hoy" (también al cobrar). No bloquea.
- **Cerrar:** opcional "Contar por billetes y monedas"; el total pasa a "Efectivo contado".
- **Reporte de cierre** (`/caja/cierres/:id`, ticket 80 mm o PDF): inicial, cobrado en efectivo,
  egresos, devoluciones, debía haber, contado, diferencia y motivo; apps/POS a revisar; egresos;
  firmas Entregó/Recibió. Sale en "Último cierre" con la caja cerrada.
- **Abrir:** botón "Igual que la última vez" con el inicial anterior.
- Tarjeta **Cobrado neto** (cobros − devoluciones); medios con su devuelto; deudas desde 7 días resaltadas.

### Pantallas (17 nov)

- **Hospitalización:** las dosis atrasadas se avisan arriba de la hoja con la más antigua lista para
  registrar. Sin signos en 12 h → aviso "toca registrar". FC/FR fuera de rango por especie en ámbar/rojo.
- **Atención:** el resumen lista la cuenta; "+ Agregar" lleva al buscador de cargos.
- **Orden de nombres** en español (tildes y Ñ en su lugar) en todas las listas.

## Regla para cada cambio

1. Si toca el backend: reiniciar el api (`actualizar-local.bat`) antes de probar la web.
2. Probar el flujo completo de la tabla, no solo la pantalla cambiada.
3. Antes de subir al servidor: `npx playwright test` en `e2e` (los 5 recorridos, en la clínica de
   pruebas `e2e@uywa.pe`; ver README).
4. Si toca la facturación: probar con token malo (sale el banner rojo y el cobro sigue) y con token
   bueno (se apaga y los comprobantes salen solos). Nunca con el token de producción en la demo.
5. Si agrega un aviso: decidir quién lo ve (tabla "Quién ve qué aviso"), si va en la campana o
   como banner, y si es rojo (impide trabajar) o ámbar (conviene saberlo).
6. Si cambia la base de datos: migración nueva en `backend/prisma/migrations` (se aplica sola al
   arrancar el api).
