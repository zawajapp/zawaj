# Zawaj · Fase 5 — Estados, matrimonios y borrar mis datos

Base: `2026-12-09-zawaj-design.md` §6.6, §6.7 y §7; fase 4: `2026-12-11-fase-4-hablar-design.md`. Este documento manda donde difiera.

## 1. Para qué

Cerrar el ciclo de un miembro: que pueda centrarse en una persona sin que otras sigan escribiéndole, que quien deja de usar la app no aparezca como disponible, que una boda saque a la pareja de la app y cuente como logro de la ciudad, y que cualquiera pueda irse borrando todo lo suyo. Sin esto la app no está lista para miembros reales.

## 2. Decidido (diseño inicial y propietario)

- **Conociendo a alguien:**
  - Lo activa el propio miembro.
  - Cada conversación es independiente. Al activarlo, **sus otras conversaciones se congelan**: la barra de escribir deja de funcionar para las dos personas, hasta que lo quite. Al quitarlo, todo vuelve a funcionar.
  - El perfil sigue visible en «Découvrir» con una etiqueta, pero **nadie puede enviarle solicitudes**.
  - La otra persona de un chat congelado ve un aviso **neutro**: «Cette conversation est en pause», sin el motivo.
- **Inactivo:** automático tras **1 mes** sin entrar. Oculto; vuelve a Disponible al entrar.
- **Casados:**
  - Lo marca **el CoAdmin** cuando la pareja se lo confirma, las dos cuentas a la vez.
  - Las dos quedan apagadas, **no se borran**, y la ciudad suma un matrimonio.
- **Matrimonios logrados:** se muestran de forma anónima, solo ciudad y cifra.
- **Borrar mis datos:**
  - Se borra todo: cuenta, perfil, fotos, WhatsApp, solicitudes y conversaciones.
  - **Los mensajes se borran para las dos partes**: la conversación desaparece también para el otro, sin dejar «mensaje eliminado».
  - Se conservan solo: el registro del panel sin datos personales, la cifra de matrimonios y la huella del email de un expulsado (ya existe).
- **Aplazado al final del proyecto, no se hace ahora:** salida rápida, cierre de sesión automático y bloqueo con PIN o huella. Seguimos en pruebas.

## 3. Enfoques considerados (inactividad)

1. **Calcularla en el momento. ← ELEGIDO.** Se guarda la última visita de cada miembro y «Découvrir» y las solicitudes se saltan a quien lleve más del plazo sin entrar. Al volver es visible al instante. Sin tareas nocturnas ni estados que se queden mal puestos.
2. **Tarea diaria** que marca y desmarca inactivos. Una pieza más que puede fallar, y alguien podría quedar oculto un día de más. Descartado.

El «último acceso» de Supabase Auth no sirve: solo cambia al poner la contraseña y la sesión dura semanas.

## 4. Decisiones mías (propuestas y aceptadas por el propietario con «sigue»)

### 4.1 Conociendo a alguien
- **Se activa desde dentro de la conversación** con esa persona («Je fais connaissance avec cette personne», en el menú ⋮). Así se sabe qué chat queda abierto. Solo en una conversación abierta, y solo una a la vez.
- **Se quita** desde la misma conversación o desde «Mon profil». También se quita sola si esa conversación termina o la otra persona borra su cuenta o se casa.
- **Mientras está activo:**
  - Sus otras conversaciones no admiten mensajes de nadie: «Cette conversation est en pause».
  - Tampoco se puede compartir contacto en ellas. Sí se puede leer, denunciar y terminar.
  - Nadie puede enviarle solicitudes nuevas: el perfil muestra la etiqueta «Fait connaissance» y el botón de solicitud no aparece.
  - Las solicitudes que ya había recibido siguen ahí. Puede rechazarlas, pero **no aceptarlas** hasta quitar la opción.
  - Él tampoco puede enviar solicitudes.
- **Lo que ven los demás:** en «Découvrir» y en su perfil, la etiqueta. A quien tiene un chat congelado con él, solo el aviso neutro de la conversación, igual en las dos direcciones.

### 4.2 Inactivo
- Cada visita a la zona de miembros apunta la hora, como mucho una vez por hora.
- Inactivo es quien lleva más de **30 días** sin visita, valor guardado en `app_settings` (`inactive_days`) para el futuro panel de ajustes.
- **Efecto:**
  - No sale en «Découvrir».
  - No se le pueden enviar solicitudes. Su página de perfil responde «no disponible» a quien no tenga ya interés mutuo con él.
  - **Sus conversaciones siguen igual**: se le puede escribir y el mensaje le espera.
- Quien nunca ha visitado tras esta fase cuenta desde la fecha de despliegue, así nadie desaparece de golpe.

### 4.3 Casados
- **Panel → ficha del miembro → «Marquer comme mariés».** Requiere el permiso `mark_marriages` y que el miembro esté en el ámbito de quien marca.
- **La pareja se elige** entre las personas con interés mutuo con ese miembro, sea la conversación actual o una terminada. No se puede escribir un nombre libre.
- **Al marcar:**
  - Las dos cuentas pasan a **casadas**.
  - Ya no aparecen en ningún sitio, todas sus conversaciones se cierran y «Conociendo a alguien» se quita.
  - Al entrar ven una pantalla de felicitación y nada más.
  - Queda en el historial del panel, sin nombres.
- **La boda cuenta para la ciudad del miembro** desde cuya ficha se marcó.
- **Deshacer:** un Admin o el Super Admin, desde la ficha de cualquiera de los dos. Las cuentas vuelven a activas, la cifra baja y las conversaciones que se cerraron por la boda vuelven a abrirse.
- Una cuenta casada no se puede volver a marcar. Para casarse otra vez, primero hay que deshacer.

### 4.4 Matrimonios logrados
- **En la página de inicio pública** y en «Accueil» de los miembros: total y desglose por ciudad, por ejemplo «12 mariages · Nador 5 · Al Hoceima 4».
- Solo ciudades con al menos una boda. Nunca nombres ni fechas.
- Si aún no hay ninguna, la sección no aparece.

### 4.5 Borrar mis datos
- **«Réglages» → «Supprimer mon compte».** Abre un aviso claro: es definitivo, se borra todo y también los mensajes para la otra persona. La persona vuelve a escribir su contraseña para confirmar.
- **El borrado es inmediato y completo:**
  - los archivos de sus fotos en el almacenamiento;
  - la cuenta de acceso;
  - en cascada: cuenta, perfil, filas de fotos, WhatsApp, solicitudes enviadas y recibidas, sus conversaciones con todos sus mensajes (los dos lados), lecturas y contactos compartidos.
- **Denuncias:**
  - Las que hizo quedan sin autor (ya es así).
  - **Las que recibió se conservan sin la persona**: se cambia la regla actual, que las borraba en cascada. El equipo ve «Compte supprimé».
- Después cierra la sesión y lleva a la página de inicio con el mensaje «Votre compte a été supprimé».
- **No pueden usarlo** las cuentas del equipo, que se gestionan desde el panel.

### 4.6 Textos
- En francés, árabe e inglés, como todo.
- Ninguna palabra de salud ni el nombre de la asociación (la prueba de palabras prohibidas sigue mandando).

## 5. No objetivos
- No hay notificación al otro cuando alguien activa «Conociendo a alguien», ni cuando se borra una cuenta: la conversación simplemente se pausa o desaparece.
- No se avisa por email antes de pasar a inactivo, porque aún no hay correos con dominio propio.
- No se puede pedir una copia de los datos antes de borrar (exportación). Queda para más adelante si se pide.
- Nada de la seguridad aplazada (§2).

## 6. Anti-objetivos
- Que alguien en «Conociendo a alguien» pueda seguir recibiendo o enviando mensajes por otra conversación.
- Que quede cualquier rastro de un miembro borrado visible para otro miembro.
- Que la cifra de matrimonios permita saber quién se casó.
- Que alguien desaparezca de «Découvrir» por inactividad el mismo día que se despliega esta fase.

## 7. Lo que se deja al constructor
- Nombres de tablas, columnas y funciones, y si «casado» es un estado de cuenta nuevo o una tabla aparte, siempre que se cumpla §4.
- Cómo se apunta la visita (función llamada desde la plantilla de la zona de miembros).
- Diseño visual siguiendo la línea actual.
