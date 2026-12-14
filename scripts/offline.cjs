// The CLI has no --offline flag. Deny outbound Node socket connections before CLI startup.
require('node:net').Socket.prototype.connect = function () {
  throw new Error('Network disabled during offline Forge lint')
}
