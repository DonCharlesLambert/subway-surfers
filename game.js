// Subway Surfers-style endless runner using Three.js
// Highly object-oriented and structured for readability

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160/build/three.module.js';
import { OBJLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160/examples/jsm/loaders/MTLLoader.js';

///////////////////////////
// Core Game Class
///////////////////////////
class Game {
    constructor() {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });

        this.clock = new THREE.Clock();
        this.score = 0;
        this.paused = false;

        this.entities = [];

        this.initRenderer();
        this.initLighting();
        this.initCamera();
        this.initScoreUI();
        this.initOverlayUI();

        this.player = new Player(this);
        this.trackManager = new TrackManager(this);
        this.obstacleManager = new ObstacleManager(this);

        this.addEntity(this.player);
        this.addEntity(this.trackManager);
        this.addEntity(this.obstacleManager);

        this.input = new InputHandler(this.player);
        window.addEventListener('keydown', () => {
            if (this.paused) {
                this.restart();
            }
        });

        this.animate = this.animate.bind(this);
        requestAnimationFrame(this.animate);
    }

    initRenderer() {
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        document.body.appendChild(this.renderer.domElement);
    }

    initLighting() {
        const light = new THREE.DirectionalLight(0xffffff, 1);
        light.position.set(5, 10, 7);
        this.scene.add(light);

        const ambient = new THREE.AmbientLight(0x404040);
        this.scene.add(ambient);
    }

    initCamera() {
        this.camera.position.set(0, 5, 10);
    }

    initScoreUI() {
        this.scoreEl = document.createElement('div');
        this.scoreEl.id = 'score';
        this.scoreEl.textContent = 'Score: 0';
        document.body.appendChild(this.scoreEl);
    }

    addEntity(entity) {
        this.entities.push(entity);
    }

    update(delta) {
        if (this.paused) {
            return;
        }
        this.entities.forEach(entity => entity.update(delta));
        this.score += this.trackManager.speed * delta;
        this.scoreEl.textContent = `Score: ${Math.floor(this.score)}`;
    }

    initOverlayUI() {
        this.gameOverEl = document.getElementById('game-over');
        if (!this.gameOverEl) {
            this.gameOverEl = document.createElement('div');
            this.gameOverEl.id = 'game-over';
            document.body.appendChild(this.gameOverEl);
        }
        this.gameOverEl.classList.add('hidden');
    }

    pause() {
        this.paused = true;
        this.gameOverEl.classList.remove('hidden');
        this.gameOverEl.innerHTML = `Game Over\nScore: ${Math.floor(this.score)}\nPress any key to restart`;
    }

    restart() {
        this.paused = false;
        this.score = 0;
        this.scoreEl.textContent = 'Score: 0';
        this.gameOverEl.classList.add('hidden');

        this.player.lane = 0;
        this.player.velocityY = 0;
        this.player.isGrounded = true;
        this.player.mesh.position.set(0, this.player.groundY, 0);

        this.obstacleManager.obstacles.forEach(obstacle => this.scene.remove(obstacle.mesh));
        this.obstacleManager.obstacles = [];
        this.obstacleManager.spawnTimer = 0;
        this.obstacleManager.spawnInterval = 2;
    }

    animate() {
        const delta = this.clock.getDelta();
        this.update(delta);
        this.renderer.render(this.scene, this.camera);
        requestAnimationFrame(this.animate);
    }
}

///////////////////////////
// Player Class
///////////////////////////
class Player {
    constructor(game) {
        this.game = game;
        this.lane = 0; // -1 left, 0 center, 1 right
        this.speed = 10;
        this.velocityY = 0;
        this.isGrounded = true;
        this.jumpPower = 15;
        this.gravity = 30;
        this.groundY = 2;

        this.mesh = this.createMesh();
        this.mesh.position.y = this.groundY;
        this.game.scene.add(this.mesh);
    }

    createMesh() {
        const geometry = new THREE.BoxGeometry(1, 2, 1);
        const material = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
        return new THREE.Mesh(geometry, material);
    }

    moveLeft() {
        this.lane = Math.max(-1, this.lane - 1);
    }

    moveRight() {
        this.lane = Math.min(1, this.lane + 1);
    }

    jump() {
        if (this.isGrounded) {
            this.velocityY = this.jumpPower;
            this.isGrounded = false;
        }
    }

    update(delta) {
        const targetX = this.lane * 3;
        this.mesh.position.x += (targetX - this.mesh.position.x) * 10 * delta;

        this.velocityY -= this.gravity * delta;
        this.mesh.position.y += this.velocityY * delta;

        if (this.mesh.position.y <= this.groundY) {
            this.mesh.position.y = this.groundY;
            this.velocityY = 0;
            this.isGrounded = true;
        }
    }
}

///////////////////////////
// Track Manager
///////////////////////////
class TrackManager {
    constructor(game) {
        this.game = game;
        this.segments = [];
        this.segmentLength = 20;
        this.speed = 10; // Move backwards

        for (let i = 0; i < 5; i++) {
            this.spawnSegment(i * this.segmentLength);
        }
    }

    spawnSegment(z) {
        const segment = new TrackSegment(this.game, z);
        this.segments.push(segment);
    }

    update(delta) {
        this.segments.forEach(segment => segment.update(delta));

        const last = this.segments[this.segments.length - 1];
        if (last.mesh.position.z < -20) {
            this.game.scene.remove(last.mesh);
            this.segments.pop();

            const firstZ = this.segments[0].mesh.position.z;
            this.spawnSegment(firstZ + this.segmentLength);
        }
    }
}

///////////////////////////
// Obstacle Manager
///////////////////////////
class ObstacleManager {
    constructor(game) {
        this.game = game;
        this.obstacles = [];
        this.spawnTimer = 0;
        this.spawnInterval = 2;
        this.spawnDistance = -150;
        this.lanes = [-3, 0, 3];
    }

    update(delta) {
        this.spawnTimer += delta;
        if (this.spawnTimer >= this.spawnInterval) {
            this.spawnTimer = 0;
            this.spawnInterval = THREE.MathUtils.randFloat(1.5, 2.5);
            this.spawnObstacle();
        }

        const playerBox = new THREE.Box3().setFromObject(this.game.player.mesh);

        for (const obstacle of this.obstacles) {
            obstacle.update(delta);
            const obstacleBox = new THREE.Box3().setFromObject(obstacle.mesh);
            if (playerBox.intersectsBox(obstacleBox)) {
                this.game.pause();
                return;
            }
        }

        this.obstacles = this.obstacles.filter(obstacle => {
            if (obstacle.mesh.position.z > 20) {
                this.game.scene.remove(obstacle.mesh);
                return false;
            }
            return true;
        });
    }

    spawnObstacle() {
        const lane = this.lanes[Math.floor(Math.random() * this.lanes.length)];
        const type = Math.random() < 0.6 ? 'barrier' : 'train';
        const z = this.spawnDistance - Math.random() * 50;
        const obstacle = new Obstacle(this.game, lane, z, type);
        this.obstacles.push(obstacle);
    }
}

///////////////////////////
// Obstacle
///////////////////////////
class Obstacle {
    constructor(game, x, z, type) {
        this.game = game;
        this.type = type;
        this.speed = this.game.trackManager.speed;

        this.mesh = this.createMesh();
        this.mesh.position.set(x, type === 'barrier' ? 1 : 0.75, z);
        this.game.scene.add(this.mesh);

        if (type === 'train') {
            this.loadTrainModel();
        }
    }

    createMesh() {
        if (this.type === 'barrier') {
            const geometry = new THREE.BoxGeometry(1, 2, 0.5);
            const material = new THREE.MeshStandardMaterial({ color: 0xff4444 });
            return new THREE.Mesh(geometry, material);
        }

        return new THREE.Group();
    }

    loadTrainModel() {
        const mtlLoader = new MTLLoader();
        mtlLoader.setPath('./assets/train/');
        mtlLoader.setResourcePath('./assets/train/');
        mtlLoader.load('Subway.mtl', (materials) => {
            materials.preload();

            const objLoader = new OBJLoader();
            objLoader.setMaterials(materials);
            objLoader.setPath('./assets/train/');
            objLoader.load('Subway.obj', (object) => {
                object.scale.set(0.1, 0.1, 0.1);
                object.rotation.y = Math.PI;
                object.position.copy(this.mesh.position);
                object.position.y = 0.75;
                object.traverse((child) => {
                    if (child.isMesh) {
                        child.material.side = THREE.DoubleSide;
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });
                this.game.scene.remove(this.mesh);
                this.game.scene.add(object);
                this.mesh = object;
            });
        });
    }

    update(delta) {
        this.mesh.position.z += this.speed * delta;
    }
}

///////////////////////////
// Track Segment
///////////////////////////
class TrackSegment {
    constructor(game, z) {
        this.game = game;
        this.speed = 10; // Move backwards

        this.mesh = this.createMesh();
        this.mesh.position.z = -z;

        this.game.scene.add(this.mesh);
    }

    createMesh() {
        const geometry = new THREE.BoxGeometry(10, 0.5, 20000);
        const material = new THREE.MeshStandardMaterial({ color: 0x333333 });
        return new THREE.Mesh(geometry, material);
    }

    update(delta) {
        this.mesh.position.z += this.speed * delta;
    }
}

///////////////////////////
// Input Handler
///////////////////////////
class InputHandler {
    constructor(player) {
        this.player = player;
        this.bindEvents();
    }

    bindEvents() {
        window.addEventListener('keydown', (e) => {
            switch (e.code) {
                case 'ArrowLeft':
                    this.player.moveLeft();
                    break;
                case 'ArrowRight':
                    this.player.moveRight();
                    break;
                case 'Space':
                    this.player.jump();
                    e.preventDefault();
                    break;
            }
        });
    }
}

///////////////////////////
// Bootstrap
///////////////////////////
new Game();
