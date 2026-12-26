'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');

const SERVICES = [
  { name: 'AuthService', script: 'services/auth-service/server.js', port: 4001 },
  { name: 'UserService', script: 'services/user-service/server.js', port: 4002 },
  { name: 'VehicleService', script: 'services/vehicle-service/server.js', port: 4003 },
  { name: 'BookingService', script: 'services/booking-service/server.js', port: 4004 },
  { name: 'PaymentService', script: 'services/payment-service/server.js', port: 4005 },
  { name: 'NotificationService', script: 'services/notification-service/server.js', port: 4006 },
  { name: 'APIGateway', script: 'services/api-gateway/server.js', port: 4000 },
];

const children = [];
let shuttingDown = false;

function stopAll() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\nStopping all DriveFlow microservices...');
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(0), 500);
}

console.log('=====================================================');
console.log('  DriveFlow Vehicle Rental Management System');
console.log('  Launching 6 Microservices + API Gateway');
console.log('=====================================================');

for (const svc of SERVICES) {
  const child = spawn(process.execPath, [path.join(__dirname, svc.script)], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  });

  child.stdout.on('data', (chunk) => {
    process.stdout.write(chunk);
  });
  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[${svc.name} ERR] ${chunk}`);
  });
  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(`[${svc.name}] exited unexpectedly with code ${code}`);
    }
  });

  children.push(child);
}

setTimeout(() => {
  console.log('-----------------------------------------------------');
  console.log('  Web App & API Gateway: http://localhost:4000');
  console.log('  Demo Customer: alex@driveflow.io / Customer@123');
  console.log('  Demo Admin:    admin@driveflow.io / Admin@123');
  console.log('-----------------------------------------------------');
}, 600);

process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);
