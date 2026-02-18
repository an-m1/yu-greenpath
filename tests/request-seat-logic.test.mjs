import test from 'node:test'
import assert from 'node:assert/strict'

function acceptedSeats(requests) {
  return requests
    .filter((r) => r.status === 'ACCEPTED')
    .reduce((sum, r) => sum + Math.max(1, Number(r.passengerCount ?? 1)), 0)
}

function seatsLeft(totalSeats, requests) {
  return Math.max(0, Math.max(1, totalSeats) - acceptedSeats(requests))
}

function canEdit(status) {
  return status === 'PENDING' || status === 'ACCEPTED'
}

function canCancel(status) {
  return status === 'PENDING' || status === 'ACCEPTED'
}

test('accepting request decrements by passengerCount', () => {
  const requests = [
    { id: 'r1', status: 'ACCEPTED', passengerCount: 2 },
    { id: 'r2', status: 'PENDING', passengerCount: 3 },
  ]

  assert.equal(seatsLeft(4, requests), 2)

  requests[1].status = 'ACCEPTED'
  assert.equal(seatsLeft(4, requests), 0)
})

test('cancelling accepted request releases seats', () => {
  const requests = [
    { id: 'r1', status: 'ACCEPTED', passengerCount: 2 },
    { id: 'r2', status: 'ACCEPTED', passengerCount: 1 },
  ]

  assert.equal(seatsLeft(4, requests), 1)
  requests[0].status = 'CANCELLED'
  assert.equal(seatsLeft(4, requests), 3)
})

test('status transition guards for edit/cancel', () => {
  assert.equal(canEdit('PENDING'), true)
  assert.equal(canEdit('ACCEPTED'), true)
  assert.equal(canEdit('REJECTED'), false)
  assert.equal(canEdit('CANCELLED'), false)

  assert.equal(canCancel('PENDING'), true)
  assert.equal(canCancel('ACCEPTED'), true)
  assert.equal(canCancel('REJECTED'), false)
})
