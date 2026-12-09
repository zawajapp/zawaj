# Zawaj: documento de diseño (prototipo funcional)

*Fecha: 9 de diciembre de 2026. Nombre «Zawaj» provisional.*

## 1. Intención y porqué

Zawaj es una aplicación web privada para que los miembros de la asociación ALCS (Marruecos) puedan encontrar marido o mujer y formar una familia. Muchos miembros quieren casarse, y no tienen un lugar seguro y discreto para conocerse. La asociación ya acompaña a estas personas a través de sus centros y mediadores en muchas ciudades; Zawaj se apoya en esa red.

Lo que se construye ahora es **la app real, hecha bien desde el principio**, con datos reales en Supabase. No es una demo ni una maqueta: no se crean perfiles inventados. Se usará primero en un piloto con 20–30 miembros de confianza.

Lo más importante es la **confidencialidad**: una fuga o un mal uso podría exponer a personas a estigma, chantaje o rechazo familiar.

## 2. Roles

Todos entran por **la misma pantalla de inicio de sesión**; el sistema detecta el rol y muestra la interfaz que le corresponde. Las cuentas de administración **no tienen ninguna interfaz de usuario normal**, solo la de administración.

| Rol | Quién | Qué puede hacer |
|---|---|---|
| **Usuario** | Miembro de ALCS que busca matrimonio | Usar la app: perfil, búsqueda, solicitudes, chat, estados |
| **CoAdmin** | Mediador/a de un centro. Uno o varios por ciudad | Solo ve y gestiona a los usuarios **de su ciudad**: genera códigos, activa y desactiva perfiles, revisa fotos. Nunca ve usuarios de otras ciudades |
| **Admin** | Responsable de la asociación | Ve los perfiles de **todas** las ciudades. Añade y borra CoAdmins. Añade y borra otros Admins. Puede generar códigos y activar usuarios (no es su trabajo habitual) |
| **Super Admin** | El propietario del proyecto. **Uno solo** | Todo lo que hace un Admin. **No puede ser borrado** por nadie. Activa y desactiva las funciones disponibles para Admins y CoAdmins (panel de permisos) |

Regla de ciudad: la ciudad que el usuario indica al registrarse decide qué CoAdmins le corresponden.

## 3. Objetivos, no objetivos y anti-objetivos

**Objetivos**
- Un espacio cerrado, solo para miembros verificados en persona por la asociación.
- Una experiencia seria, orientada al matrimonio.
- Control fino de la asociación: cada centro gestiona lo suyo; el Super Admin decide qué puede hacer cada rol.
- Funciona en móvil, tablet y ordenador, sin pasar por tiendas de aplicaciones.

**No objetivos (por ahora)**
- SMS (se verá más adelante si la app funciona bien).
- Apps nativas de Android/iPhone.
- Cifrado de extremo a extremo del chat (más adelante; ver §8).
- Bloquear capturas de pantalla (imposible en una app web).
- Pagos de cualquier tipo.

**Anti-objetivos (sería un fracaso aunque funcione)**
- Que aparezca **cualquier palabra relacionada con la salud, el VIH o una enfermedad**, o el nombre de la asociación, en la app, la dirección web, el icono, los correos o las notificaciones.
- Que un CoAdmin pueda ver usuarios de otra ciudad, aunque sea manipulando la web: las reglas tienen que estar en la base de datos, no solo en las pantallas.
- Que la app se parezca a una app de citas rápidas («deslizar», «me gusta»).
- Que una cuenta sin activar guarde datos delicados (fotos, perfil).

## 4. Restricciones

- **Idiomas:** árabe, francés e inglés. El árabe se muestra de derecha a izquierda. Sin darija.
- **Dispositivos:** diseño adaptable a móvil, tablet y PC. Instalable como acceso directo en el móvil (PWA) con **nombre e icono neutros**.
- **Cuentas:** todo el mundo entra con **email y contraseña**. Sin SMS.
- **Infraestructura ya creada por el propietario:** repositorio GitHub `zawajapp/zawaj`, cuenta de **Supabase** y cuenta de **Vercel**.
- **Dominio:** de momento la dirección gratuita de Vercel. Sin dominio propio, el envío de emails tendrá límites (riesgo de spam); habrá que añadir un dominio y un servicio de email antes del piloto.
- Todos los archivos del proyecto se guardan también en la carpeta local del propietario `H:\\Zawaj App`.
- **Marco legal marroquí** (ley 09-08 de datos personales): minimizar datos, consentimiento explícito para fotos y datos, derecho a borrar todo. No se guardan números de documentos de identidad.
- El propietario no programa: el código y las decisiones técnicas son del constructor, explicadas en lenguaje sencillo.

## 5. Enfoques considerados

1. **Next.js + Supabase, publicado en Vercel. ← ELEGIDO.** Web moderna, instalable como PWA, buen soporte de idiomas y RTL. Las reglas de acceso viven en Supabase (Row Level Security) y las acciones delicadas (códigos, roles, permisos) en el servidor, no en el navegador.
2. **React simple (Vite) + Supabase.** Más ligero, pero las acciones delicadas quedarían más expuestas en el navegador o repartidas en funciones sueltas. Descartado.
3. **Herramientas sin código (Bubble, FlutterFlow).** Menos control sobre privacidad y seguridad, que aquí es lo esencial. Descartado.

## 6. Cómo funciona (decidido con el propietario)

### 6.1 Registro y activación de un usuario
1. **Registro online:** solo email, contraseña y ciudad. Nada más.
2. **Email automático** con texto neutro: cómo activar la cuenta, a qué centro de su ciudad ir, e información de confidencialidad. Sin palabras de salud ni nombre de la asociación.
3. **En el centro:** el CoAdmin de su ciudad verifica la identidad (mirando el documento, sin copiarlo), confirma que busca matrimonio en serio, la persona firma en papel el compromiso de confidencialidad, y el CoAdmin genera un **código**.
4. La persona **introduce el código** en la app → cuenta activada.
5. Completa su **perfil** y sube **al menos 5 fotos reales**. El perfil **no es visible** para otros hasta que un CoAdmin revisa que las fotos corresponden a esa persona y lo aprueba.
6. Cuentas **no activadas en 30 días se borran** automáticamente.

**Personas que viven lejos de un centro:** aprovechan su visita periódica a la ciudad (cada 1–3 meses); llaman antes al centro y el mediador les da cita el mismo día. No requiere nada especial en la app.

### 6.2 Códigos de activación
- El código va ligado a **una cuenta pendiente concreta**: el CoAdmin busca el email de la persona (que tiene delante) entre las cuentas pendientes de su ciudad y genera el código solo para ella. Si la ciudad registrada no coincide, el CoAdmin la corrige a la suya antes de activar.
- Generados por un CoAdmin (o Admin/Super Admin si tienen la función activada).
- **Un solo uso**, caducan a los **7 días**.
- Ligados a la ciudad del CoAdmin que los genera.
- El número del código se apunta en el papel firmado: el papel y el perfil quedan enlazados sin escribir nombres en la app.
- Si se pierde, se genera otro y el anterior deja de funcionar.

### 6.3 Perfil
**Sexo** (obligatorio, confirmado por el CoAdmin al verificar a la persona y no modificable después). Campos orientados al matrimonio: estado civil, hijos, si desea tener hijos, ciudad, si está dispuesto/a a mudarse, práctica religiosa, trabajo. (El resto de campos básicos, como nombre visible o edad, los decide el constructor con criterio de mínimos datos.)

### 6.3 bis Quién ve a quién
- Cada usuario ve los perfiles de **personas del sexo opuesto de todas las ciudades**.
- Solo perfiles activos y aprobados; nunca cuentas pendientes, desactivadas o en OFF.

### 6.4 Fotos
- Álbum de **mínimo 5 fotos reales**, verificadas por el CoAdmin.
- **Una sola foto visible** para todos los miembros; el **álbum completo** se abre solo cuando las dos personas han mostrado interés mutuo (ver 6.5).
- Protección: sin descarga, sin copiar, sin clic derecho, sin arrastrar; las fotos no se guardan en la galería ni en la caché del navegador; enlaces de corta duración.
- **Marca de agua invisible con el identificador de quien mira**, para saber de qué cuenta sale una foto filtrada.
- Quien difunda una foto queda expulsado (compromiso firmado).

### 6.5 Contacto entre miembros
- **Nada de deslizar ni «me gusta» rápidos.** Un miembro envía una **solicitud de presentación con un mensaje escrito**.
- Si la otra persona acepta → interés mutuo: se abre el álbum completo de ambos y el **chat**.
- **Chat** dentro de la app: no se permiten fotos, enlaces ni números de teléfono en los mensajes (se bloquean).
- **Nadie de la asociación puede leer los chats**, solo las dos personas. Ningún rol de administración tiene acceso a las conversaciones.
- Botón **«Compartir mi contacto»**: el número de WhatsApp solo aparece cuando **las dos personas** aceptan.
- Botón **«Denunciar»** en cada perfil y cada conversación. Quien denuncia **elige y adjunta él mismo** los mensajes que quiere mostrar; solo eso lo ve el CoAdmin de la ciudad del denunciado (o un Admin).
- Primeras citas presenciales: las organiza el mediador fuera de la app (en el centro, y después con las familias si ambos quieren).

### 6.6 Estados del perfil
| Estado | Cómo se activa | Efecto |
|---|---|---|
| **Disponible** | Por defecto tras la aprobación | Visible y contactable |
| **Conociendo a alguien** | Lo activa el propio usuario, manualmente | Visible con una etiqueta, pero nadie puede contactarle |
| **Inactivo** | Automático tras **1 mes** sin entrar | Oculto; vuelve a Disponible al entrar de nuevo |
| **Casado/a (OFF)** | Lo marca el **CoAdmin** cuando la pareja se lo confirma (las dos cuentas a la vez) | Las dos cuentas quedan en OFF, **no se borran**; la ciudad suma un matrimonio en §6.7 |

### 6.7 Matrimonios logrados
Una sección de la app muestra los matrimonios conseguidos **de forma anónima: solo el nombre de la ciudad**. Las cifras sirven también a la asociación para informes y financiación.

### 6.8 Panel de administración
- **CoAdmin:** lista de usuarios de su ciudad (pendientes, activos, desactivados), generar códigos, activar/desactivar perfiles, revisar fotos, ver denuncias de su ciudad.
- **Admin:** lo mismo para todas las ciudades, más gestionar CoAdmins y Admins.
- **Super Admin:** lo mismo que Admin, más el **panel de permisos** para activar y desactivar funciones de Admins y CoAdmins. Los permisos se aplican **por rol** (todos los CoAdmins igual, todos los Admins igual). Funciones activables como mínimo: generar códigos, activar/desactivar usuarios, revisar fotos, ver denuncias, marcar matrimonios, gestionar CoAdmins, gestionar Admins.
- Las cuentas de administración entran con email + contraseña **+ segundo factor** (código de una app autenticadora).

## 7. Seguridad y privacidad (requisitos)

- Reglas de acceso en la base de datos (Row Level Security de Supabase): la ciudad de un CoAdmin limita todo lo que puede leer y modificar.
- Acciones delicadas (generar/canjear códigos, cambiar roles y permisos, aprobar fotos) solo en el servidor.
- Fotos en almacenamiento privado, servidas con enlaces firmados de corta duración y cabeceras que impiden la caché.
- Cierre de sesión automático tras unos minutos sin uso.
- Botón de **salida rápida** que lleva a una pantalla neutra.
- Desbloqueo de la app con **PIN o huella** en el móvil.
- Registro de las acciones de los administradores (quién activó, desactivó, generó códigos, cambió permisos).
- Un usuario puede pedir que se **borren todos sus datos y fotos**: perfil, fotos y sus mensajes (en la conversación del otro aparecen como «mensaje eliminado»). Se conserva solo: el registro de acciones de administración sin datos personales, la cifra anónima de matrimonios, y una huella cifrada (hash) del email de una persona **expulsada** para impedir que vuelva a registrarse.
- Política de privacidad clara en árabe, francés e inglés; consentimiento explícito al completar el perfil.

## 8. Lo que es honesto decir

- **Capturas de pantalla:** una web no puede bloquearlas en ningún sistema. La protección es la marca de agua invisible y el compromiso firmado.
- **Chat:** en esta versión va cifrado en tránsito y almacenado cifrado en la base de datos, no de extremo a extremo. El cifrado de extremo a extremo queda para una versión posterior.

## 9. Orden de construcción propuesto

1. **Base:** inicio de sesión único, roles, ciudades, panel de administración (gestión de Admins/CoAdmins y permisos), registro de usuario, email de bienvenida, generación y canje de códigos, borrado de cuentas sin activar.
2. **Perfil y fotos:** perfil, subida de fotos, revisión por el CoAdmin, protección de fotos.
3. **Encontrarse:** búsqueda, solicitudes de presentación, interés mutuo, álbum.
4. **Hablar:** chat, compartir contacto, denuncias.
5. **Estados y cierre:** estados del perfil, matrimonios logrados, salida rápida, bloqueo con PIN, borrado de datos.

## 10. Decisiones tomadas por Claude (revisables por el propietario)
- Códigos ligados a una cuenta pendiente concreta (§6.2).
- Permisos por rol, no por persona (§6.8).
- El CoAdmin marca el matrimonio (§6.6).
- Qué se conserva al borrar una cuenta (§7).
- Administradores con segundo factor (§6.8).

## 11. Lo que se deja al constructor

- Estructura del código, librerías concretas, diseño de tablas y nombres.
- Diseño visual (siguiendo la línea de la presentación: tonos cálidos, serio y acogedor).
- Método técnico de la marca de agua invisible, siempre que identifique a quien mira.
- Servicio de envío de emails.
- Lista inicial de ciudades y cómo se gestiona.
- Campos básicos del perfil más allá de los listados, con criterio de mínimos datos.
- Cómo se implementa el desbloqueo con PIN o huella en la web.
