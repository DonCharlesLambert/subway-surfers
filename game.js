// Subway Surfers-style endless runner using Three.js
// Highly object-oriented and structured for readability

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160/build/three.module.js';
import { OBJLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160/examples/jsm/loaders/MTLLoader.js';
import { FBXLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160/examples/jsm/loaders/GLTFLoader.js';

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
        this.coins = 0;
        this.paused = false;

        this.entities = [];

        this.initRenderer();
        this.initLighting();
        this.initCamera();
        this.initScoreUI();
        this.initOverlayUI();

        this.player = new Player(this);
        this.coinManager = new CoinManager(this);
        this.obstacleManager = new ObstacleManager(this);
        this.trackManager = new TrackManager(this);

        this.addEntity(this.player);
        this.addEntity(this.coinManager);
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
        // Main directional light from above-front (creates shadows and depth)
        const mainLight = new THREE.DirectionalLight(0xffffff, 1.2);
        mainLight.position.set(10, 15, 10);
        mainLight.castShadow = true;
        mainLight.shadow.mapSize.width = 2048;
        mainLight.shadow.mapSize.height = 2048;
        mainLight.shadow.camera.far = 500;
        mainLight.shadow.camera.left = -50;
        mainLight.shadow.camera.right = 50;
        mainLight.shadow.camera.top = 50;
        mainLight.shadow.camera.bottom = -50;
        this.scene.add(mainLight);

        // Fill light from back (reduces harsh shadows)
        const fillLight = new THREE.DirectionalLight(0xffffff, 0.5);
        fillLight.position.set(-10, 10, -10);
        this.scene.add(fillLight);

        // High ambient light for visibility (Subway Surfers style)
        const ambient = new THREE.AmbientLight(0xffffff, 0.8);
        this.scene.add(ambient);

        // Slight warm tone with hemispheric light
        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.3);
        this.scene.add(hemiLight);
    }

    initCamera() {
        this.camera.position.set(0, 5, 10);
    }

    initScoreUI() {
        this.scoreEl = document.createElement('div');
        this.scoreEl.id = 'score';
        this.scoreEl.textContent = 'Score: 0';
        document.body.appendChild(this.scoreEl);

        this.coinEl = document.createElement('div');
        this.coinEl.id = 'coins';
        this.coinEl.textContent = 'Coins: 0';
        document.body.appendChild(this.coinEl);
    }

    addEntity(entity) {
        this.entities.push(entity);
    }

    update(delta) {
        if (this.paused) {
            this.player.update(delta)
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
        this.coins = 0;
        this.scoreEl.textContent = 'Score: 0';
        this.coinEl.textContent = 'Files: 0';
        this.gameOverEl.classList.add('hidden');

        this.player.lane = 0;
        this.player.velocityY = 0;
        this.player.isGrounded = true;
        this.player.mesh.position.set(0, this.player.groundY, 0);
        this.player.stunAction.stop();
        this.player.jogAction.play();

        this.obstacleManager.obstacles.forEach(obstacle => this.scene.remove(obstacle.mesh));
        this.obstacleManager.obstacles = [];
        this.obstacleManager.spawnTimer = 0;
        this.obstacleManager.spawnInterval = 2;

        this.coinManager.coins.forEach(coin => this.scene.remove(coin.mesh));
        this.coinManager.coins = [];
        this.coinManager.spawnTimer = 0;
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
        this.groundY = 0.5;
        this.mixer = new THREE.AnimationMixer();

        this.mesh = this.createMesh();
        this.mesh.position.y = this.groundY;
        this.game.scene.add(this.mesh);

        this.loadPlayerModel();
    }

    createMesh() {
        return new THREE.Group();
    }

    loadPlayerModel() {
        const loader = new FBXLoader();
        loader.setPath('./assets/trump/');

        loader.load('jog.fbx', (object) => {

            object.scale.set(0.03, 0.03, 0.03);
            object.position.copy(this.mesh.position);
            object.rotation.y = Math.PI;

            // MATERIAL FIX
            object.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    child.material.transparent = false;
                    child.material.opacity = 1;
                }
            });

            // ANIMATION FIX
            this.mixer = new THREE.AnimationMixer(object);
            const action = this.mixer.clipAction(object.animations[0]);
            action.play();
            this.jogAction = action;

            this.game.scene.remove(this.mesh);
            this.game.scene.add(object);
            this.mesh = object;

            // Load jump animation
            const jumpLoader = new FBXLoader();
            jumpLoader.setPath('./assets/trump/');
            jumpLoader.load('jump.fbx', (jumpObject) => {
                const jumpClip = jumpObject.animations[0];
                this.jumpAction = this.mixer.clipAction(jumpClip);
            });
            
            // Load stun animation
            const stunLoader = new FBXLoader();
            stunLoader.setPath('./assets/trump/');
            stunLoader.load('stun.fbx', (stunObject) => {
                const stunClip = stunObject.animations[0];
                this.stunAction = this.mixer.clipAction(stunClip);
                this.stunAction.setLoop(THREE.LoopOnce);
                this.stunAction.clampWhenFinished = true;
            });
        });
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
            if (this.jogAction) {
                this.jogAction.stop();
            }
            if (this.jumpAction) {
                this.jumpAction.play();
            }
        }
    }

    stun(){
        if (this.jogAction) {
            this.jogAction.stop();
        }
        if (this.jumpAction) {
            this.jumpAction.stop();
        }
        this.stunAction.play();

    }

    update(delta) {
        const targetX = this.lane * 2;
        this.mesh.position.x += (targetX - this.mesh.position.x) * 10 * delta;

        this.velocityY -= this.gravity * delta;
        this.mesh.position.y += this.velocityY * delta;

        if (this.mesh.position.y <= this.groundY) {
            this.mesh.position.y = this.groundY;
            this.velocityY = 0;
            this.isGrounded = true;
            if (this.jumpAction) {
                this.jumpAction.stop();
            }
            if (this.jogAction) {
                this.jogAction.play();
            }
        }
        this.mixer.update(delta);
    }
}

///////////////////////////
// Track Manager
///////////////////////////
class TrackManager {
    constructor(game) {
        this.game = game;
        this.game.trackManager = this; // Allow access from other classes
        this.segments = [];
        this.segmentLength = 293.2330078125;
        this.speed = 10; // Move backwards
        this.nextSpawnZ = 0;
        this.lanes = [-2, 0, 2]; // Lane positions
        for (let i = 0; i < 3; i++) {
            this.spawnSegment();
        }
    }

    spawnSegment() {
        let z;
        if (this.segments.length === 0) {
            z = 0;
        } else {
            const last = this.segments[this.segments.length - 1];
            z = last.mesh.position.z - this.segmentLength + 10; // Add overlap to prevent gaps
        }
        const segment = new TrackSegment(this.game, z);
        this.segments.push(segment);

        // Spawn coin and obstacle for this segment
        const coinLane = Math.random() < 0.8 ? this.lanes[Math.floor(Math.random() * this.lanes.length)] : null;
        if (coinLane !== null) {
            this.game.coinManager.spawnCoinAt(z - this.segmentLength / 2, coinLane);
        }

        if (Math.random() < 0.5) { // 50% chance for obstacle per segment
            let obstacleLane;
            do {
                obstacleLane = this.lanes[Math.floor(Math.random() * this.lanes.length)];
            } while (obstacleLane === coinLane); // Avoid same lane as coin
            const obstacleZ = z - this.segmentLength / 4; // Different position than coin
            this.game.obstacleManager.spawnObstacleAt(obstacleZ, obstacleLane);
        }
    }

    update(delta) {
        this.segments.forEach(segment => segment.update(delta));
        console.log(this.segmentLength);

        const first = this.segments[0];

        // when segment passes camera
        if (first.mesh.position.z > this.segmentLength * 2) {
            this.game.scene.remove(first.mesh);
            this.segments.shift();

            this.spawnSegment();
        }
    }
}

///////////////////////////
// Obstacle Manager
///////////////////////////
class ObstacleManager {
    constructor(game) {
        this.game = game;
        this.game.obstacleManager = this; // Allow access from other classes
        this.obstacles = [];
        this.spawnTimer = 0;
        this.spawnInterval = 2;
        this.spawnDistance = -50;
        this.lanes = [-2, 0, 2];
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
                this.game.player.stun();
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

    spawnObstacleAt(z, lane) {
        const type = Math.random() < 0.6 ? 'barrier' : 'train';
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
        }else{
            this.loadBarrierModel();
        }
    }

    createMesh() {
        return new THREE.Group();
    }

    loadTrainModel() {
        const mtlLoader = new MTLLoader();
        mtlLoader.setPath('./assets/train/');
        mtlLoader.setResourcePath('./assets/train/');
        mtlLoader.load(`Subway.mtl`, (materials) => {
            materials.preload();

            const objLoader = new OBJLoader();
            objLoader.setMaterials(materials);
            objLoader.setPath('./assets/train/');
            objLoader.load(`Subway.obj`, (object) => {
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

    loadBarrierModel() {
        const loader = new GLTFLoader();
        loader.setPath('./assets/barrier/');

        loader.load('barrier.glb', (gltf) => {
            const object = gltf.scene;

            object.scale.set(0.4, 0.4, 0.4);
            object.position.x += 10;
            object.rotation.y = -Math.PI / 2;
            object.position.copy(this.mesh.position);
            object.position.y = 1;

            object.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;

                    if (child.material) {
                        child.material.side = THREE.DoubleSide;
                    }
                }
            });

            this.game.scene.remove(this.mesh);
            this.game.scene.add(object);
            this.mesh = object;
        });
    }

    update(delta) {
        this.mesh.position.z += this.speed * delta;
    }
}

///////////////////////////
// Coin Manager
///////////////////////////
class CoinManager {
    constructor(game) {
        this.game = game;
        this.coins = [];
        this.spawnTimer = 0;
        this.spawnInterval = 2;
        this.spawnDistance = -50;
        this.lanes = [-2, 0, 2];
    }

    update(delta) {
        // Coins are spawned per track segment, not randomly
        // this.spawnTimer += delta;
        // if (this.spawnTimer >= this.spawnInterval) {
        //     this.spawnTimer = 0;
        //     this.spawnInterval = THREE.MathUtils.randFloat(1.5, 3.0);
        //     this.spawnCoin();
        // }

        const playerBox = new THREE.Box3().setFromObject(this.game.player.mesh);

        for (const coin of this.coins) {
            coin.update(delta);
            const coinBox = new THREE.Box3().setFromObject(coin.mesh);
            if (playerBox.intersectsBox(coinBox)) {
                this.collectCoin(coin);
                return;
            }
        }

        this.coins = this.coins.filter(coin => {
            if (coin.mesh.position.z > 20) {
                this.game.scene.remove(coin.mesh);
                return false;
            }
            return true;
        });
    }

    spawnCoin() {
        const lane = this.lanes[Math.floor(Math.random() * this.lanes.length)];
        const z = this.spawnDistance - Math.random() * 50;
        const coin = new Coin(this.game, lane, z);
        this.coins.push(coin);
    }

    spawnCoinAt(z, lane) {
        const coin = new Coin(this.game, lane, z);
        this.coins.push(coin);
    }

    collectCoin(coin) {
        this.game.coins++;
        this.game.coinEl.textContent = `Files: ${this.game.coins}`;
        this.game.scene.remove(coin.mesh);
        this.coins = this.coins.filter(c => c !== coin);
    }
}

///////////////////////////
// Coin
///////////////////////////
class Coin {
    constructor(game, x, z) {
        this.game = game;
        this.speed = 10;

        this.mesh = this.createMesh();
        this.mesh.position.set(x, 1.5, z);
        this.game.scene.add(this.mesh);

        this.loadCoinModel();
    }

    createMesh() {
        return new THREE.Group();
    }

    loadCoinModel() {
        const loader = new GLTFLoader();
        loader.setPath('./assets/coins/');

        loader.load('files.glb', (gltf) => {
            const object = gltf.scene;

            object.scale.set(4, 4, 4);
            object.position.copy(this.mesh.position);
            object.position.y = 1.5;

            object.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    if (child.material) {
                        child.material.side = THREE.DoubleSide;
                    }
                }
            });

            this.game.scene.remove(this.mesh);
            this.game.scene.add(object);
            this.mesh = object;
        });
    }

    update(delta) {
        this.mesh.position.z += this.speed * delta;
        // Rotate the coin for visual effect
        this.mesh.rotation.y += delta * 2;
    }
}

///////////////////////////
// Track Segment
///////////////////////////
class TrackSegment {
    constructor(game, z) {
        this.game = game;
        this.speed = 10;

        this.mesh = this.createMesh();
        this.mesh.position.z = z;

        this.game.scene.add(this.mesh);

        this.loadEnvironmentModel();
    }

    createMesh() {
        return new THREE.Group();
    }

    loadEnvironmentModel() {
        const loader = new GLTFLoader();
        loader.setPath('./assets/environment/');
        loader.load('environment.glb', (gltf) => {
            const object = gltf.scene;
            object.scale.set(0.1, 0.1, 0.1);
            object.position.set(-11.5, -8, 0);
            object.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    if (child.material) {
                        child.material.side = THREE.DoubleSide;
                    }
                }
            });
            this.mesh.add(object);
            this.setSegmentLength(object);
        });
    }

    setSegmentLength(object){
        const box = new THREE.Box3().setFromObject(object);
        const size = new THREE.Vector3();
        box.getSize(size);
        this.game.trackManager.segmentLength = size.z;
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
