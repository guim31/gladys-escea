# Escea

Conecte sus chimeneas de gas **Escea** a Gladys, en su red local, con el protocolo que usa la
app de Escea: sin la nube.

> **Desarrollada sin el hardware: sus comentarios son bienvenidos.** La integración sigue la
> especificación del protocolo de red de Escea y la biblioteca `pescea` que usa Home Assistant,
> y se prueba contra una chimenea simulada. Cuéntenos en el foro de Gladys cómo se comporta con
> la suya.

## Lo que obtiene

Un dispositivo por chimenea:

- **fuego** encendido/apagado;
- **temperatura de consigna**, de 4 a 30 °C en grados enteros;
- **temperatura ambiente**, medida por la chimenea (grados enteros);
- **ventilación boost** y **solo efecto llama**, dos interruptores que se excluyen (ambos
  apagados: ventilación automática);
- **en línea** o no.

## Requisitos

- Gladys 5.2.0 o posterior.
- Una chimenea de gas Escea con su módulo de red (con el que habla la app de Escea), en la misma
  red local que Gladys, con una **dirección IP fija** (una reserva DHCP en su router).
- Nada más: la chimenea no pide contraseña en la red local.

## Configuración

| Ajuste                                 | Qué introducir                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Direcciones de las chimeneas           | Direcciones IP, separadas por comas, p. ej. `192.0.2.10`. Vacío: use la búsqueda.     |
| Intervalo de actualización             | De 10 s a 1 min (30 s por defecto). Un pequeño intercambio UDP por chimenea cada vez. |
| Permitir órdenes                       | Desactivado por defecto: vea más abajo.                                               |
| Idioma de los nombres de las funciones | Nombres de las funciones de una chimenea nueva.                                       |

Guarde y use **Probar la conexión**: muestra el número de serie de cada chimenea, si está
encendida y la temperatura ambiente, o por qué no responde. Las chimeneas aparecen entonces en
la pestaña **Descubrir**: añádalas.

## Búsqueda

La pestaña **Descubrir** también puede buscar: Gladys difunde en su red la petición «buscar
chimeneas» del protocolo (puerto UDP 3300, que la pantalla de instalación le pide autorizar) y
ofrece las chimeneas que responden. Según el firmware, la chimenea puede enviar su respuesta donde
Gladys no escucha: si la búsqueda no encuentra nada, introduzca la dirección en la configuración.
Una vez añadida, una chimenea se lee en su última dirección conocida aunque no esté en la
configuración, y se vuelve a encontrar en una dirección nueva en cuanto usted la introduce.

## Órdenes

Mientras **Permitir órdenes** esté desactivado, Gladys solo lee las chimeneas: cualquier cambio
se rechaza, en rojo. Una vez activado, el fuego, la consigna, la ventilación boost y el efecto
llama se ajustan desde el dispositivo, el widget y las escenas. Las órdenes genéricas de
interruptor del núcleo («encender/apagar los interruptores» en una escena o en el chat) llegan
entonces también al fuego. El widget pide confirmación antes de encender o apagar.

Un fuego de gas que nadie vigila es un riesgo: permita las órdenes solo si acepta que una escena,
o una pulsación equivocada, encienda la chimenea.

Cómo se comporta la chimenea:

- Tras encender o apagar, necesita alrededor de un minuto antes de la siguiente orden: Gladys
  indica cuántos segundos esperar. El apagado se envía siempre, incluso durante ese minuto o cuando la chimenea parece inaccesible.
- La ventilación boost y el efecto llama se rechazan mientras el fuego está apagado (Gladys lee la
  chimenea justo antes): la chimenea se encendería sola. Activar uno desactiva el otro; desactivar
  uno deja el otro como está.
- Una orden que la chimenea no confirma puede aplicarse de todos modos: compruebe su estado antes
  de volver a intentarlo.

## Escenas

Disparador **Escea: consigna alcanzada**: la chimenea está encendida y la habitación acaba de
alcanzar su temperatura de consigna (estaba por debajo en la lectura anterior). Filtro por
chimenea. Variables: nombre de la chimenea, temperatura ambiente, temperatura de consigna. Nunca
se dispara al iniciar la integración, ni cuando vuelve una chimenea inaccesible.

Acción **Orden de la chimenea Escea** (requiere «Permitir órdenes»): encender, ajustando antes la
consigna si lo desea, o apagar (la consigna se ignora entonces). Falla en rojo si la chimenea
rechaza la orden o no responde.

## Panel

El widget **Escea** muestra las temperaturas ambiente y de consigna, y luego el fuego y el modo de
ventilación. Con las órdenes permitidas, añade **Encender**, **Apagar**, un botón que abre un
formulario para la consigna y, mientras el fuego está encendido, **Boost** y **Solo llama** (una
nueva pulsación vuelve a la ventilación automática). El ajuste **Ocultar** quita el bloque de
estado, los botones de encendido, el botón de consigna o los botones de ventilación.

## Límites

- Desarrollada sin el hardware: el protocolo procede de la especificación de Escea y de pescea;
  no se conoce el comportamiento exacto de cada modelo y firmware. Cuéntenoslo.
- Las programaciones de la chimenea siguen en la app de Escea.
- Las temperaturas van en grados enteros: es lo que envía la chimenea.
- El protocolo no tiene contraseña: cualquiera en su red local puede controlar la chimenea, como
  con la app de Escea.
- La búsqueda puede no encontrar nada (vea más arriba): entonces hay que introducir la dirección.

## Solución de problemas

- **No responde**: compruebe la dirección, que la chimenea está alimentada y responde en la app de
  Escea, y que Gladys y la chimenea están en la misma red. Un cortafuegos debe dejar pasar el
  puerto UDP 3300.
- **No es una chimenea Escea**: otro dispositivo ha respondido en esa dirección.
- **Inaccesible** (en línea a 0): la chimenea no ha respondido dos veces seguidas; sus últimos
  valores se mantienen. Se vuelve a identificar por su número de serie en cuanto responde.
- Registros: ponga `LOG_LEVEL=debug` para ver cada intercambio.

## Créditos

Construida a partir de la especificación de las comunicaciones de red de las chimeneas Escea y de
lo que [pescea](https://github.com/lazdavila/pescea) (Laz Davila, GPL-3.0) aprendió de las
chimeneas, tal como lo usa la integración `escea` de Home Assistant (Apache 2.0). No se ha copiado
código. Sin relación con Escea.
