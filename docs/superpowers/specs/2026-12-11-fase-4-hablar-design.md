# Zawaj · Fase 4 — Hablar

Base: `2026-12-09-zawaj-design.md` §6.5 y §8; fase 3: `2026-12-11-fase-3-encontrarse-design.md`. Este documento manda donde difiera.

## 1. Para qué

Que dos personas con interés mutuo puedan conocerse hablando dentro de la app, con seguridad, y que cuando las dos lo quieran puedan pasar a WhatsApp. Si algo va mal, deben poder avisar al equipo y cortar la conversación.

## 2. Decidido (diseño inicial y usuaria)

- **Chat:**
  - Solo entre dos personas con **interés mutuo**.
  - No se permiten fotos, enlaces ni números de teléfono: se bloquean con la misma regla de las solicitudes.
  - **Nadie de la asociación puede leer los chats**: ningún rol tiene una pantalla ni una función para leerlos.
  - Los mensajes se guardan **cifrados en la base de datos**, sin cifrado de extremo a extremo (queda para una versión posterior). La usuaria sabe que quien tenga acceso técnico total a Supabase podría, en teoría, descifrarlos.
- **«Compartir mi contacto»:** el WhatsApp guardado en el perfil solo aparece cuando **los dos** lo han pulsado.
- **«Denunciar»:**
  - Está en cada perfil y en cada conversación.
  - Quien denuncia **elige él mismo** los mensajes que quiere adjuntar.
  - Solo eso lo ve el CoAdmin de la ciudad del denunciado, o un Admin.

## 3. Decisiones mías

- **La conversación es la solicitud aceptada:** una por pareja.
- **Se puede escribir** mientras los dos sigan visibles: cuenta activa y perfil aprobado. Si uno deja de estarlo, la conversación queda en solo lectura con el aviso «Profil indisponible».
- **Mensajes:**
  - de 1 a 1000 caracteres;
  - como mucho 30 por minuto y persona, para frenar abusos;
  - no se pueden borrar ni editar en esta versión.
- **Cifrado:**
  - Cada mensaje se cifra con una clave guardada en el **Vault de Supabase** (el almacén de secretos), nunca en el código.
  - Solo la función que entrega los mensajes a los dos participantes la usa.
- **Mensajes nuevos:**
  - La conversación abierta se actualiza sola cada pocos segundos.
  - El menú «Messages» muestra el número de conversaciones con mensajes sin leer.
  - Sin notificaciones por email: esperan al dominio propio.
- **Compartir contacto:**
  - El botón se desactiva si la persona aún no puso su WhatsApp en el perfil, y se le explica dónde ponerlo.
  - Se puede retirar mientras el otro no haya aceptado. Una vez que los dos lo han compartido ya no se puede retirar, porque el otro ya lo ha visto.
- **«Mettre fin à la conversation»:**
  - Cualquiera de los dos puede terminar la conversación.
  - Se cierra el chat y el álbum deja de verse para los dos.
  - La otra persona ve «Cette conversation est terminée».
  - No se puede volver a pedir presentación a esa persona durante **24 horas** (decidido por la usuaria).
  - Es necesario para que alguien incómodo pueda cortar sin depender del equipo.
- **Denuncia:**
  - Hay que elegir un motivo: comportement inapproprié, faux profil, harcèlement, demande d’argent, autre.
  - Se puede añadir una nota (máximo 500 caracteres).
  - Se adjuntan solo los mensajes marcados (máximo 20). Se guarda una copia de esos mensajes para el equipo: es lo que la persona decide enseñar.
  - Al denunciar desde una conversación se ofrece también terminarla.
  - La persona denunciada no recibe ningún aviso.
- **Panel del equipo, nueva página «Signalements»** (permiso «Voir les signalements»):
  - lista de denuncias abiertas de su ámbito;
  - en cada una: motivo, nota, mensajes adjuntos y enlace a la ficha del miembro denunciado;
  - botón «Classer» con nota interna obligatoria;
  - desactivar o expulsar se hace desde Membres, con lo que ya existe;
  - cada acción queda en el historial.

- **Ajustes guardados en la base de datos (usuaria):**
  - Plazos como este se guardan en una tabla de ajustes (`app_settings`), no en el código.
  - En una fase futura, el panel de administración tendrá una pantalla para cambiarlos.
  - En esta fase entran:
    - `end_wait_hours` = 24 (espera tras terminar una conversación);
    - `messages_per_minute` = 30.
  - El plazo de 30 días tras un rechazo, de la fase 3, se migrará a esta tabla cuando se haga esa pantalla.

## 4. Pantallas

- **Messages (`/app/messages`):**
  - Lista de conversaciones con la foto, el nombre, el último mensaje recortado y un punto si hay mensajes sin leer.
  - Si no hay ninguna: «Vous pourrez discuter ici avec les personnes avec qui l’intérêt est mutuel».
- **Conversación (`/app/messages/<id>`):**
  - Arriba: nombre y foto (enlace a la ficha) y un menú ⋯ con «Partager mon contact», «Signaler» y «Mettre fin».
  - Burbujas de mensajes y campo de escritura abajo.
  - Encima de los mensajes, el estado del contacto compartido: «Vous avez partagé · en attente» o, cuando ya está compartido por los dos, el número con un botón «Ouvrir WhatsApp».
- **Ficha de un miembro:** en interés mutuo, el botón «Écrire» lleva a la conversación. Añade también «Signaler».
- **Panel → Signalements:** lista y detalle.

## 5. Seguridad

- **Los mensajes, las denuncias y los contactos compartidos** no se leen directamente desde fuera: todo pasa por funciones que comprueban quién llama.
- **Lectura de mensajes:** solo la pueden hacer los dos participantes. Ninguna función del equipo devuelve mensajes, salvo la copia que viene dentro de una denuncia.
- **El WhatsApp de otro** solo sale cuando los dos lo han compartido y la conversación sigue abierta.
- **Pruebas:** todo se prueba con PGlite. En las pruebas, la clave de cifrado sale de un ajuste de prueba porque PGlite no tiene Vault.

## 6. Fuera de esta fase

- Cifrado de extremo a extremo.
- Notificaciones por email.
- Estado «Conociendo a alguien».
- Inactivo tras un mes.
- Matrimonios.
- Borrado de datos.

## 7. Enfoques

Un solo enfoque sensato, el mismo de las fases anteriores: funciones del servidor en Postgres con pruebas, más páginas de Next.js. Para los mensajes nuevos elijo **consultar cada pocos segundos** y no el «tiempo real» de Supabase. El tiempo real exigiría abrir la tabla de mensajes a lecturas directas con reglas propias, y eso complica la promesa de que nadie más los lee. Para pocas conversaciones a la vez, consultar cada pocos segundos basta.
