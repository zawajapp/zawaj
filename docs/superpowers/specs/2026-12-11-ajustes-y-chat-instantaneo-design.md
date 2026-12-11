# Zawaj · Ajustes en el panel y chat instantáneo

Base: diseño general y fases 3–5. Este documento manda donde difiera. Los correos quedan aplazados hasta que el propietario tenga su dominio.

## 1. Para qué

- **Ajustes:** el propietario quiere controlar desde el panel, sin tocar código, las reglas que decide el equipo, e ir cambiándolas poco a poco según vea.
- **Chat instantáneo:** que un mensaje aparezca al momento en la pantalla del otro, en vez de tardar hasta 5 segundos.

## 2. Decidido (propietario)

- **Pantalla de ajustes en el panel, con cinco valores:**

  | Ajuste | Valor actual |
  |---|---|
  | Espera tras terminar una conversación | 24 horas |
  | Mensajes por minuto y persona | 30 |
  | Días sin entrar para pasar a inactivo | 30 |
  | **Días de espera tras un rechazo** (nuevo) | 30 |
  | **Máximo de solicitudes pendientes** (nuevo) | 5 |

- Los largos de los mensajes (20–300 en la presentación, 1000 en el chat) siguen fijos.
- **Chat instantáneo** con un aviso que no lleva el texto; la búsqueda cada 5 segundos se queda como respaldo.
- Correos: no ahora.

## 3. Enfoques

**Ajustes.** Una sola forma sensata: los valores viven en `app_settings`, que ya existe, y todas las reglas los leen con `setting_int`. La pantalla solo los cambia, dentro de límites.

**Chat instantáneo.**
1. **Aviso desde la base de datos por un canal privado. ← ELEGIDO.** Un disparador sobre `messages` envía un aviso con Supabase Realtime (`realtime.send`) al canal privado `chat:<id de la conversación>`. Unas reglas de acceso sobre `realtime.messages` dejan escuchar ese canal solo a las dos personas. La pantalla, al recibirlo, pide los mensajes nuevos con la función de siempre.
2. *Escuchar los cambios de la tabla `messages`:* descartado. La tabla está cerrada a propósito: cifrada y sin acceso directo.
3. *Que avise el navegador de quien envía:* descartado. Se podría falsear, y además no avisa si el envío lo hace otra pestaña.

## 4. Decisiones mías

### 4.1 Ajustes
- **Solo el Super Admin** ve y cambia la pantalla: «Réglages», en el grupo «Configuration» del panel.
- **Límites** (para que un error no rompa la app). Fuera de rango, la pantalla muestra el error y no guarda.

  | Ajuste | Clave | Mínimo | Máximo |
  |---|---|---|---|
  | Espera tras terminar | `end_wait_hours` | 0 | 720 |
  | Mensajes por minuto | `messages_per_minute` | 5 | 120 |
  | Días para inactivo | `inactive_days` | 7 | 365 |
  | Espera tras rechazo | `declined_wait_days` | 0 | 365 |
  | Solicitudes pendientes | `max_pending` | 1 | 20 |

- **Cada cambio queda en el historial del panel:** qué ajuste y de qué valor a qué valor (no son datos personales).
- **Todas las reglas leen el ajuste en vez del número fijo.** Esto cubre `send_intro`, `get_member` y cualquier otra función donde aparezcan hoy «30 days» o «5». El constructor debe buscarlos todos en las migraciones.
- **Los textos que dicen el número lo toman del ajuste:**
  - «… dans {days} jours», «… {count} demandes en attente», «… {hours} heures après…», en los tres idiomas;
  - con plural donde haga falta (1 jour / 2 jours);
  - las horas se muestran como «24 heures», y si son múltiplos de 24 a partir de 48, como «2 jours».
- **Lectura para los miembros:** una función `public_settings()` que devuelve solo estos cinco números, para que las pantallas los muestren. No son secretos.

### 4.2 Chat instantáneo
- **El aviso no lleva texto** del mensaje: solo el id de la conversación. El texto sigue cifrado y se pide por la función de siempre.
- Al recibir el aviso, la conversación abierta pide los nuevos al momento.
- La búsqueda cada 5 segundos se mantiene por si el canal se corta (móvil en segundo plano, red mala).
- **Solo el chat abierto escucha.** La lista de conversaciones y el número de no leídos siguen como ahora.
- Si Realtime no está disponible, la app funciona igual que hoy.

## 5. No objetivos
- Ajustes para los largos de los mensajes, para los 30 días de las cuentas sin activar o para la cantidad de fotos.
- Que los CoAdmins o los Admins cambien ajustes.
- «Escribiendo…», confirmación de lectura o notificaciones fuera de la app.
- Correos.

## 6. Anti-objetivos
- Que el aviso del canal deje ver el texto de un mensaje, o que alguien que no está en la conversación pueda escucharla.
- Que un texto siga diciendo «30 jours» cuando el ajuste dice otra cosa.
- Que un valor absurdo guardado por error deje la app inservible.

## 7. Lo que se deja al constructor
- Nombres de funciones, cómo se organiza la pantalla y cómo se conecta el canal en el navegador (cliente de `src/lib/supabase/browser.ts`).
