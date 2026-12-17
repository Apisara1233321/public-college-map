import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// 1. ตั้งค่าฉาก กล้อง และตัวเรนเดอร์
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf7f9fc);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
const defaultCamPos = new THREE.Vector3(0, 32, 42);
camera.position.copy(defaultCamPos);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

// ตัวเรนเดอร์หมุด 2D บนโลก 3D
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.top = '0px';
labelRenderer.domElement.style.pointerEvents = 'none';
container.appendChild(labelRenderer.domElement);

// 2. ระบบหมุน 360° และลากเลื่อนแผนที่
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI / 2.05;
controls.minDistance = 10;
controls.maxDistance = 90;

// 3. แสงสว่างและพื้นแผนที่
scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(20, 40, 20);
dirLight.castShadow = true;
scene.add(dirLight);

const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 70),
    new THREE.MeshStandardMaterial({ color: 0xeef2f5 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// เส้นตารางพื้นบางๆ ให้เห็นมิติเวลาหมุน
const grid = new THREE.GridHelper(70, 35, 0xcccccc, 0xe0e0e0);
scene.add(grid);

// 4. ตัวแปรจัดการข้อมูลตึกและหมุด
let allBuildings = [];
let currentIndex = 0;
let pinElements = {};
let navLine = null;
const clickableMeshes = [];

// --- ส่วนสำหรับโหลดไฟล์โมเดล 3D จริง (.glb) เมื่อปั้นเสร็จ ---
/*
const gltfLoader = new GLTFLoader();
gltfLoader.load('/models/college.glb', (gltf) => {
    scene.add(gltf.scene);
});
*/

// 5. โหลดข้อมูลตึกและแผนกจากฐานข้อมูล
async function fetchBuildings(query = '') {
    const res = await fetch('/api/buildings?q=' + encodeURIComponent(query));
    allBuildings = await res.json();

    const dropdownEl = document.getElementById('building-dropdown');
    dropdownEl.innerHTML = '';

    allBuildings.forEach((b, index) => {
        // สร้างรายการในกล่อง Dropdown เมื่อกด "ตึกอาคาร"
        const item = document.createElement('div');
        item.className = 'dropdown-item';
        item.innerHTML = `<span>📍</span> <span><strong>${b.building_code}</strong> ${b.name}</span>`;
        item.onclick = () => {
            selectBuilding(index);
            dropdownEl.classList.remove('show');
        };
        dropdownEl.appendChild(item);

        // สร้างโมเดลกล่องตึก + หมุดปักตำแหน่ง 3D (สร้างครั้งเดียว)
        if (!scene.getObjectByName(b.mesh_name)) {
            const box = new THREE.Mesh(
                new THREE.BoxGeometry(5, 4, 5),
                new THREE.MeshStandardMaterial({ color: 0x3b7dd8 })
            );
            box.position.set(b.target_x, 2, b.target_z);
            box.name = b.mesh_name;
            box.userData = { index };
            scene.add(box);
            clickableMeshes.push(box);

            // สร้างไอคอนหมุด 📍 ลอยบนตึก
            const pinDiv = document.createElement('div');
            pinDiv.className = 'map-pin';
            pinDiv.textContent = '📍';
            pinDiv.title = `${b.building_code}: ${b.name}`;
            pinDiv.onclick = (e) => {
                e.stopPropagation();
                selectBuilding(index);
            };
            pinElements[b.id] = pinDiv;

            const pinLabel = new CSS2DObject(pinDiv);
            pinLabel.position.set(0, 3.2, 0);
            box.add(pinLabel);
        }
    });
}

// 6. เลือกตึกและเปิดการ์ดด้านขวา
function selectBuilding(index) {
    if (index < 0 || index >= allBuildings.length) return;
    currentIndex = index;
    const b = allBuildings[index];

    // เปลี่ยนสีหมุดที่เลือกให้เด่นขึ้น (สีแดงเลือดหมูตามภาพ)
    Object.values(pinElements).forEach(el => el.classList.remove('selected'));
    if (pinElements[b.id]) pinElements[b.id].classList.add('selected');

    // เลื่อนกล้องไปโฟกัสตึกนั้น
    controls.target.set(b.target_x, 2, b.target_z);
    camera.position.set(b.target_x, 20, b.target_z + 22);

    // ใส่ข้อมูลในการ์ดด้านขวา
    document.getElementById('card-title').innerText = `${b.building_code} ${b.name}`;
    document.getElementById('card-code').innerText = b.building_code;
    document.getElementById('card-img').src = b.image_url;

    const deptListEl = document.getElementById('card-depts');
    deptListEl.innerHTML = '';
    if (b.departments && b.departments.length > 0) {
        b.departments.forEach(d => {
            deptListEl.innerHTML += `<div class="dept-item"><strong>[${d.floor}] ${d.dept_name}</strong><br><small>${d.detail}</small></div>`;
        });
    } else {
        deptListEl.innerHTML = '<div class="dept-item">ไม่มีข้อมูลแผนกย่อย</div>';
    }

    document.getElementById('info-card').style.display = 'block';

    // ปุ่มนำทาง
    document.getElementById('btn-navigate').onclick = () => drawRoute(b.waypoints);
}

// 7. วาดเส้นทางนำทาง 3D
function drawRoute(waypoints) {
    if (navLine) scene.remove(navLine);
    if (!waypoints || waypoints.length === 0) return;

    const points = waypoints.map(pt => new THREE.Vector3(pt[0], 0.3, pt[1]));
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.1);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.3, 8, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0x6b141a });

    navLine = new THREE.Mesh(tubeGeo, tubeMat);
    scene.add(navLine);
}

// 8. การควบคุมปุ่มต่างๆ ตามภาพ UI
// เปิด-ปิด Dropdown เมื่อกดคำว่า "ตึกอาคาร"
document.getElementById('btn-buildings-tab').onclick = () => {
    document.getElementById('building-dropdown').classList.toggle('show');
};

// สลับปุ่ม Active บนแถบเมนูด้านบน
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (btn.id !== 'btn-buildings-tab') {
            document.getElementById('building-dropdown').classList.remove('show');
        }
    });
});

// ปุ่มลูกศร < > ในการ์ดด้านขวา เลื่อนดูตึกก่อนหน้า / ถัดไป
document.getElementById('btn-prev').onclick = () => {
    const prevIdx = (currentIndex - 1 + allBuildings.length) % allBuildings.length;
    selectBuilding(prevIdx);
};
document.getElementById('btn-next').onclick = () => {
    const nextIdx = (currentIndex + 1) % allBuildings.length;
    selectBuilding(nextIdx);
};

document.getElementById('btn-close-card').onclick = () => {
    document.getElementById('info-card').style.display = 'none';
};

// ปุ่มรูปคนมุมซ้ายล่าง (ปรับกล้องลงระดับสายตาเหมือนเดินอยู่หน้าประตู)
document.getElementById('btn-person-view').onclick = () => {
    controls.target.set(0, 2, 0);
    camera.position.set(0, 3.5, 25);
};

// ปุ่มหมุนอัตโนมัติ (↻)
const btnRotate = document.getElementById('btn-auto-rotate');
btnRotate.onclick = () => {
    controls.autoRotate = !controls.autoRotate;
    btnRotate.classList.toggle('active', controls.autoRotate);
};

// ปุ่มซูม + / - และอัปเดตตัวเลข 100%
function updateZoomDisplay() {
    const dist = camera.position.distanceTo(controls.target);
    const percent = Math.round((52 / dist) * 100);
    document.getElementById('zoom-percent').innerText = percent + '%';
}

document.getElementById('btn-zoom-in').onclick = () => {
    camera.position.lerp(controls.target, 0.2);
    updateZoomDisplay();
};
document.getElementById('btn-zoom-out').onclick = () => {
    const dir = camera.position.clone().sub(controls.target);
    camera.position.add(dir.multiplyScalar(0.25));
    updateZoomDisplay();
};
controls.addEventListener('change', updateZoomDisplay);

// ปุ่มรีเซ็ตมุมกล้อง (⊕)
document.getElementById('btn-reset-cam').onclick = () => {
    controls.autoRotate = false;
    btnRotate.classList.remove('active');
    controls.target.set(0, 0, 0);
    camera.position.copy(defaultCamPos);
    updateZoomDisplay();
};

// ค้นหาจากช่อง Search ด้านบนซ้าย
document.getElementById('search-input').addEventListener('input', (e) => {
    fetchBuildings(e.target.value);
    document.getElementById('building-dropdown').classList.add('show');
});

// คลิกที่ตัวโมเดลตึก 3D โดยตรง
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
window.addEventListener('click', (e) => {
    if (e.target.closest('.top-navbar') || e.target.closest('.info-card') || e.target.closest('.bottom-center-controls')) return;
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(clickableMeshes);
    if (hits.length > 0) selectBuilding(hits[0].object.userData.index);
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    labelRenderer.setSize(window.innerWidth, window.innerHeight);
});

// เริ่มโหลดข้อมูล
fetchBuildings();

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
}
animate();
