# Phone remote and HTTP API

Glance serves a small page on port 7420 for the devices on your home network. Every request needs the key that is part of its link. Scan the code under **Phone and network** to open it on your phone. It looks like the tray menu: your scenes with their pictures, then monitors and sound, light or dark as the phone is. Sending and bringing back monitors shows once a computer is linked.

<img src="img/anim/phone.gif" alt="A phone shows the Glance page with a list of scenes. A tap on Couch switches the desk behind it: the monitors turn off and the TV turns on. A tap on Work laptop at the top shows that computer's scenes, and a tap on Just the laptop switches it." width="720">

<img src="img/phone.png" alt="The phone page. Home PC and Work laptop at the top, five scenes with pictures, then monitors with Send to Work laptop, Bring back and Turn on buttons, then sound sliders." width="320">

The same port takes plain HTTP requests, so a Stream Deck or Home Assistant can drive it:

```sh
# what scenes and screens there are
curl -H "Authorization: Bearer <key>" http://<this-pc>:7420/api/state

# switch scene, by id or name
curl -X POST -H "Authorization: Bearer <key>" -d '{"scene": "Couch"}' http://<this-pc>:7420/api/scene

# change a monitor's input, by code, label or the computer plugged in
curl -X POST -H "Authorization: Bearer <key>" -d '{"display": "Main monitor", "input": "Work laptop"}' http://<this-pc>:7420/api/input

# turn a monitor off
curl -X POST -H "Authorization: Bearer <key>" -d '{"display": "Side monitor", "on": false}' http://<this-pc>:7420/api/power

# sound: use an output, set its volume (0 to 1) or mute it. The ids are in /api/state
curl -X POST -H "Authorization: Bearer <key>" -d '{"id": "<output id>", "volume": 0.4}' http://<this-pc>:7420/api/sound

# a scene's picture as a small JPEG, for scenes whose entry in /api/state has a "pic"
curl -H "Authorization: Bearer <key>" http://<this-pc>:7420/api/art/<scene id>

# the computers linked to this one, and any of the requests above passed on to one of them
curl -H "Authorization: Bearer <key>" http://<this-pc>:7420/api/peers
curl -H "Authorization: Bearer <key>" http://<this-pc>:7420/api/peer/<id>/state
```

A key for one computer also reaches the computers linked to it, for scenes, scene pictures, monitors and sound. It never shows their keys.

Tools that can only open a link can use `GET` with `?key=<key>&scene=Couch` instead. Scenes started this way skip the keep-or-go-back question, because nobody is at the screen to answer it.
