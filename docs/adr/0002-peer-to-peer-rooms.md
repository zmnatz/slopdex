# Peer-to-peer rooms through the public PeerJS broker

The games can be played on several devices at once. The app is a static site on GitHub Pages, so it has no server to relay a game, and browsers can't discover devices on the local network.

We connect devices directly with WebRTC data channels, using PeerJS and its free public broker only to introduce them. One device hosts and is the sole authority on the game; guests render the state it sends and request actions. `utils/roomLink.ts` is the only module that touches PeerJS.

## Considered options

- **Our own signaling server**: no third party, but something to host and maintain.
- **Exchanging QR codes**: no server at all, but each guest needs a two-way scan with a camera.

## Consequences

- Hosting and joining need internet access and depend on the broker being up. A game under way doesn't need the broker.
- Networks that isolate devices from each other can prevent a connection.
- A room code is one of 1,320, shared by everyone using the site, and joining needs no approval. A stranger could guess one, which is acceptable for a game that shares nothing private.
