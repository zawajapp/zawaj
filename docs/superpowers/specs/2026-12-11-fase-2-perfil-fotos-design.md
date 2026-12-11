# Zawaj · Fase 2 — Perfil y fotos

Diseño base: `2026-12-09-zawaj-design.md` (secciones 6.3, 6.4, 7, 8, 9). Este documento lo concreta para la fase 2 y manda sobre él donde difieran.

## 1. Para qué

Que cada miembro activo pueda presentarse de forma seria y verificada: un perfil con sus datos y al menos 5 fotos reales, revisado por el CoAdmin de su ciudad antes de que nadie lo vea. Sin perfiles verificados no hay búsqueda ni chat (fase 3).

## 2. Flujo (decidido por la usuaria)

1. La persona se registra **con su nombre y apellido reales (obligatorios)**. En el centro, el CoAdmin los ve en Membres, comprueba que corresponden a la persona que tiene delante y le da el código → cuenta **activa**.
2. El usuario **crea su perfil completo**: datos y fotos. Al enviarlo, queda **en revisión**. Nadie más lo ve.
3. El CoAdmin de su ciudad ve en el panel los perfiles **pendientes de revisar** y comprueba que todo es real: que las fotos son de esa persona, el sexo, la fecha de nacimiento y el resto de datos.
4. **Aprobar** → el perfil queda aprobado (visible para otros a partir de la fase 3).
   **Devolver con una nota** → el usuario ve la nota, corrige y vuelve a enviar. *(Decisión mía: sin esto, el CoAdmin solo podría aprobar o desactivar.)*

## 3. Datos del perfil

| Campo | Obligatorio | Quién lo ve (fase 3) | Notas |
|---|---|---|---|
| Nombre visible (nombre de pila o apodo) | Sí | Todos | 2–30 caracteres. Nunca apellidos por defecto. |
| Nombre y apellido reales | **Sí, en el registro** | Solo si la persona marca "mostrar" en su perfil | Decidido por la usuaria. Sirven para identificar a la persona en el centro. Se guardan en la cuenta, no en el perfil; el equipo de su ámbito siempre los ve; los demás miembros, solo si ella lo elige. Se pueden corregir desde el panel por el equipo, no por el usuario tras la activación. |
| Sexo (hombre / mujer) | Sí | Todos | Se bloquea tras la primera aprobación. |
| Fecha de nacimiento | Sí | Los demás ven solo la **edad** | Mínimo 18 años. Se bloquea tras la primera aprobación. El CoAdmin la comprueba con la persona delante. |
| Ciudad | — | Todos | Se toma del centro de la cuenta; no se escribe dos veces. |
| Estado civil anterior (nunca casado/a, divorciado/a, viudo/a) | No | Todos | Decidido por la usuaria: opcional. |
| Hijos y cuántos | No | Todos | Opcional. |
| Si desea tener hijos (sí / no / quizá) | No | Todos | Opcional. |
| Dispuesto/a a mudarse (sí / no / quizá) | No | Todos | |
| Práctica religiosa (practicante / moderada / poco) | No | Todos | |
| Trabajo | No | Todos | Texto corto, máximo 60 caracteres. |
| Sobre mí | No | Todos | Máximo 500 caracteres. |

- La edad se calcula siempre a partir de la fecha. Nunca se guarda aparte.
- **Consentimiento explícito** (ley 09-08): una casilla obligatoria al enviar el perfil por primera vez. Se guarda la fecha en que se aceptó.
- Sin palabras de salud ni el nombre de la asociación en ningún texto (lo vigila la prueba de palabras prohibidas que ya existe).

## 4. Fotos

- Entre **5 y 8** fotos. Una de ellas es la **principal**: será la única visible para todos en la fase 3. El álbum completo se abre con el interés mutuo (fase 3).
- Se pueden reordenar, cambiar la principal y borrar, sin bajar nunca de 5 para poder enviar.
- **Protección:**
  - Las fotos se guardan en un almacenamiento **privado** (bucket `photos`, sin acceso público).
  - Solo se sirven a través de la app (`/api/photo/<id>`), que comprueba quién pide y con qué permiso.
  - Cabeceras `Cache-Control: no-store, private`: el navegador no las guarda.
  - En pantalla: sin clic derecho, sin arrastrar, sin seleccionar y sin "guardar imagen" en móvil (`-webkit-touch-callout: none`).
  - Al cambiar de pestaña o de app se emborronan.
  - Un capturador de pantalla no se puede bloquear desde una web: para eso está el compromiso firmado y la marca de agua.
- **Marca de agua invisible:** al servir cada foto se esconde en los píxeles un código corto de la cuenta que la está viendo. Así, si alguien difunde una foto, se puede saber de qué cuenta salió.
  - *Límite honesto:* sobrevive a que alguien guarde el archivo, pero no a todas las capturas con recompresión fuerte.
- **Tratamiento al subir:**
  - El navegador reduce la foto a un máximo de 1600 px antes de enviarla (Vercel no acepta envíos de más de 4,5 MB).
  - El servidor la vuelve a codificar y quita los metadatos (EXIF, GPS).
  - Formatos admitidos: JPEG, PNG, WebP. El iPhone ya convierte HEIC a JPEG al subir.

## 5. Estados del perfil

`borrador` → (enviar) → `en revisión` → `aprobado` | `devuelto`
`devuelto` → (corregir y enviar) → `en revisión`

Si un perfil **aprobado** cambia sus **fotos** o su **nombre visible**, vuelve a `en revisión` y deja de ser visible hasta que se apruebe de nuevo. *(Decisión mía: son justo las cosas que el CoAdmin verifica.)* Los cambios en el resto de campos (trabajo, sobre mí…) se guardan sin revisión.

## 6. Quién puede qué (en la base de datos, con RLS y funciones en el servidor)

- **El usuario:**
  - Lee y edita solo su propio perfil y sus fotos.
  - No puede cambiar el sexo ni la fecha tras la primera aprobación.
  - No puede ponerse a sí mismo como aprobado.
  - Solo una cuenta **activa** puede tener perfil (una cuenta pendiente no guarda datos delicados).
- **CoAdmin con el permiso "Vérifier les photos":** ve y revisa los perfiles de **su ciudad**.
- **Admin y Super Admin:** los de todas las ciudades.
- Aprobar y devolver se hace solo con funciones del servidor, y cada acción queda en el **historial**.
- Las fotos de otros usuarios **no se sirven a ningún usuario** en esta fase. La regla de "foto principal visible / álbum con interés mutuo" se abre en la fase 3.

## 7. Pantallas

**Usuario (móvil primero, mismo estilo noche y arco dorado):**
- **Inicio (`/app`):** el estado del perfil con un mensaje claro y un botón:
  - "Crea tu perfil"
  - "En revisión: el equipo de tu centro lo está revisando"
  - "Te piden un cambio: <nota>"
  - "Perfil aprobado"
- **Mi perfil (`/app/profile`):** el formulario por bloques (Sobre ti · Situación familiar · Vida · Fotos) y una vista previa "así te verán".
- **Fotos:** una cuadrícula para subir, ordenar, marcar la principal y borrar.
- **Menú del usuario:** barra inferior en el móvil y lateral en el ordenador.
  - Inicio, Mi perfil, Ajustes (idioma, cerrar sesión).
  - "Descubrir" y "Mensajes" aparecen como **"Bientôt"**, desactivados, para que se entienda lo que viene. *(Decisión mía.)*

**Equipo (panel actual):**
- Nueva página **"À vérifier"** en el grupo Personnes, con un número de pendientes.
- Lista de perfiles en revisión de su ámbito → ficha completa: datos, edad, fecha, sexo, todas las fotos en grande, email y centro.
- Botones **Approuver** y **Demander une correction** (con nota obligatoria).
- En **Membres**, cada fila muestra el **nombre y apellido** de la persona, el estado de su perfil, y la búsqueda acepta nombre además de email.
- **Registro:** dos campos nuevos obligatorios, Nombre y Apellido (2–40 caracteres cada uno). Las cuentas ya creadas (como la de prueba) reciben un valor en la migración.

## 8. Enfoques considerados

- **Subida de fotos.**
  - A) Subir directo del navegador al almacenamiento con un enlace firmado.
  - B) Reducir en el navegador y procesar en nuestro servidor.
  - **Elegido B:** así el servidor quita los metadatos y valida el archivo, y nunca se guarda un original con GPS. A es más rápido, pero guardaría lo que el usuario mande sin control.
- **Servir fotos.**
  - A) Enlaces firmados de Supabase.
  - B) Una ruta propia que comprueba permisos y pone la marca de agua.
  - **Elegido B:** A no permite marca de agua por quien mira, y el enlace firmado se podría compartir mientras dure.
- **Datos del perfil.**
  - A) Columnas dentro de `accounts`.
  - B) Tabla `profiles` aparte.
  - **Elegido B:** separa la cuenta (rol, estado, centro) de los datos personales y facilita el borrado total de la fase 5.

## 9. Fuera de esta fase

Búsqueda, ver perfiles de otros, solicitudes, interés mutuo, chat, denuncias, modo pausa, matrimonios y borrado de datos (fases 3–5).

## 10. Cuenta de prueba

`test@test.com` recibe un perfil completo y aprobado con 5 imágenes de prueba **generadas** (ilustraciones abstractas, no fotos de personas reales). Así se puede ver cómo queda sin usar caras de nadie.

## 11. Para quien lo construya

- Pruebas en PGlite para todas las reglas de acceso del punto 6, igual que en la fase 1.
- Textos en árabe, francés e inglés. El árabe, de derecha a izquierda.
- Revisión de móvil a 360 px con capturas antes de dar nada por terminado.
- Migraciones nuevas a partir de `0010`.
