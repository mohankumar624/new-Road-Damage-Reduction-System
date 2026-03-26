import { db, storage } from './firebase-config.js';

document.addEventListener('DOMContentLoaded', () => {
    // Initialize the map if the map container exists
    const mapElement = document.getElementById('map');
    
    if (mapElement) {
        // Center the map (using a default location, e.g., Madurai)
        const map = L.map('map').setView([9.9252, 78.1198], 12);
        // Keep references so we can remove old layers on each snapshot update.
        let reportMarkers = [];
        let heatLayer = null;

        // Add OpenStreetMap tiles
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        // Fix for grey tiles on initial load
        setTimeout(() => { map.invalidateSize(); }, 500);

        // Load reports safely from Firestore
        db.collection("reports").onSnapshot((snapshot) => {
            const reports = [];
            snapshot.forEach(doc => {
                reports.push({ id_fb: doc.id, ...doc.data() });
            });

            // Clear previous layers to avoid duplicate markers/heatmap.
            reportMarkers.forEach(m => map.removeLayer(m));
            reportMarkers = [];
            if (heatLayer) {
                map.removeLayer(heatLayer);
                heatLayer = null;
            }

            const heatPoints = [];

            reports.forEach(r => {
                if (r.coords && r.coords.lat && r.coords.lng) {
                    const latlng = [parseFloat(r.coords.lat), parseFloat(r.coords.lng)];
                    const color = r.status === 'Resolved' ? '#10b981' : '#ef4444';
                    const marker = L.circleMarker(latlng, {
                        radius: 8,
                        fillColor: color,
                        color: "#fff",
                        weight: 2,
                        opacity: 1,
                        fillOpacity: 0.8
                    }).addTo(map);

                    marker.bindPopup(`
                        <b>Complaint #${r.id}</b><br>
                        Road: ${r.roadType}<br>
                        Status: <span style="color:${color}">${r.status}</span><br>
                        <i>${r.description}</i>
                    `);

                    heatPoints.push([...latlng, 0.7]);
                    reportMarkers.push(marker);
                }
            });

            // Initialize Heatmap if points exist
            if (typeof L.heatLayer === 'function' && heatPoints.length > 0) {
                heatLayer = L.heatLayer(heatPoints, {
                    radius: 25,
                    blur: 15,
                    maxZoom: 17,
                    gradient: {0.4: 'green', 0.65: 'yellow', 1: 'red'}
                }).addTo(map);
            }

            // Dummy static markers if no reports exist (to show visually)
            if (reports.length === 0) {
                const m1 = L.circleMarker(
                    [9.9252, 78.1198],
                    { radius: 8, fillColor: "#ef4444", color: "#fff", weight: 2, fillOpacity: 0.8 }
                ).addTo(map).bindPopup("Example Severe Damage");
                const m2 = L.circleMarker(
                    [9.9352, 78.1298],
                    { radius: 8, fillColor: "#10b981", color: "#fff", weight: 2, fillOpacity: 0.8 }
                ).addTo(map).bindPopup("Example Fixed Road");
                reportMarkers.push(m1, m2);
            }
        });
        
        // Add Marker on Click (for future reporting functionality)
        map.on('click', (e) => {
            console.log("Map clicked at: ", e.latlng);
            // In a real app, this would open the report form with coordinates
        });
    }

    // Initialize Admin Map for Live Location Tracking
    const adminMapElement = document.getElementById('admin-map');
    if (adminMapElement) {
        const adminMap = L.map('admin-map').setView([0, 0], 2);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(adminMap);

        let adminMarker;
        let firstLocation = true;

        if ("geolocation" in navigator) {
            navigator.geolocation.watchPosition((position) => {
                const { latitude, longitude } = position.coords;
                const latlng = [latitude, longitude];

                if (!adminMarker) {
                    // Create Admin Marker (Blue Circle)
                    adminMarker = L.circleMarker(latlng, {
                        radius: 8,
                        fillColor: "#3b82f6",
                        color: "#fff",
                        weight: 2,
                        opacity: 1,
                        fillOpacity: 0.9
                    }).addTo(adminMap);
                    adminMarker.bindPopup("<b>Admin (You)</b><br>Live Location Tracking").openPopup();
                } else {
                    adminMarker.setLatLng(latlng);
                }

                if (firstLocation) {
                    adminMap.setView(latlng, 15);
                    firstLocation = false;
                }
            }, (error) => {
                console.error("Error tracking location: ", error);
                alert("Please enable location access for the Admin Dashboard to track your position.");
            }, {
                enableHighAccuracy: true,
                maximumAge: 0,
                timeout: 5000
            });
        } else {
            alert("Geolocation is not supported by your browser.");
        }

        // Admin Table Logic
        const adminTableBody = document.getElementById('admin-table-body');
        if (adminTableBody) {
            renderAdminTable([]);
        }

        // Admin Real-time Tracking
        db.collection("reports").onSnapshot((snapshot) => {
            const reports = [];
            snapshot.forEach((doc) => {
                reports.push({ id_fb: doc.id, ...doc.data() });
            });
            renderAdminTable(reports);
        });

        function renderAdminTable(reports) {
            if (reports.length === 0) {
                adminTableBody.innerHTML = '<tr><td colspan="6" style="padding: 20px; text-align:center;">No complaints found.</td></tr>';
                return;
            }

            adminTableBody.innerHTML = reports.map(r => `
                <tr style="border-bottom: 1px solid #f1f5f9;">
                    <td style="padding: 10px;">#${r.id}</td>
                    <td style="padding: 10px;">
                        ${r.image ? `<img src="${r.image}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 4px;">` : 'No Image'}
                    </td>
                    <td style="padding: 10px; text-transform: capitalize;">${r.roadType}</td>
                    <td style="padding: 10px;">
                         <select data-id="${r.id_fb}" class="status-update-select" style="padding: 5px; border-radius: 4px; font-size: 12px;">
                            <option value="Submitted" ${r.status === 'Submitted' ? 'selected' : ''}>Submitted</option>
                            <option value="Under Review" ${r.status === 'Under Review' ? 'selected' : ''}>Under Review</option>
                            <option value="Assigned" ${r.status === 'Assigned' ? 'selected' : ''}>Assigned</option>
                            <option value="In Progress" ${r.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                            <option value="Resolved" ${r.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
                        </select>
                    </td>
                    <td style="padding: 10px;">
                        ${
                            r.coords && r.coords.lat && r.coords.lng
                                ? `<button class="view-map-btn" data-lat="${r.coords.lat}" data-lng="${r.coords.lng}" style="background:none; border:none; color: #3b82f6; cursor:pointer; font-size: 12px;">Map</button>`
                                : `<span style="color:#94a3b8; font-size: 12px;">No coords</span>`
                        }
                    </td>
                </tr>
            `).join('');

            // Attach listeners to dynamically created elements
            document.querySelectorAll('.status-update-select').forEach(sel => {
                sel.addEventListener('change', (e) => updateReportStatus(e.target.dataset.id, e.target.value));
            });
            document.querySelectorAll('.view-map-btn').forEach(btn => {
                btn.addEventListener('click', (e) => viewOnMap(e.target.dataset.lat, e.target.dataset.lng));
            });
        }

        async function updateReportStatus(docId, newStatus) {
            try {
                await db.collection("reports").doc(docId).update({ status: newStatus });
                alert(`Status updated to ${newStatus}`);
            } catch (e) {
                console.error("Error updating status:", e);
                alert("Failed to update status.");
            }
        }

        window.viewOnMap = (lat, lng) => {
            const latNum = parseFloat(lat);
            const lngNum = parseFloat(lng);
            if (Number.isFinite(latNum) && Number.isFinite(lngNum)) {
                adminMap.setView([latNum, lngNum], 18);
                L.popup().setLatLng([latNum, lngNum]).setContent("Report Location").openOn(adminMap);
            }
        };
    }

    // Report Form Geolocation Logic
    const locateBtn = document.getElementById('locate-me-btn');
    const reportMapElement = document.getElementById('report-map');
    
    // Image Preview Logic
    const imageInputs = ['damage-image', 'damage-camera-image']
        .map(id => document.getElementById(id))
        .filter(Boolean);
    const previewContainer = document.getElementById('image-preview-container');
    const previewImage = document.getElementById('image-preview');
    let capturedImageBase64 = null;

    if (imageInputs.length > 0) {
        imageInputs.forEach((inputEl) => {
            inputEl.addEventListener('change', function() {
                const file = this.files && this.files[0];
                if (!file) return;

                const reader = new FileReader();
                reader.onload = function(e) {
                    // Update shared preview for both "Choose" and "Camera" inputs.
                    previewImage.src = e.target.result;
                    previewContainer.style.display = 'block';
                    capturedImageBase64 = e.target.result;
                };
                reader.readAsDataURL(file);
            });
        });
    }

    if (locateBtn && reportMapElement) {
        let reportMap;
        let reportMarker;

        locateBtn.addEventListener('click', () => {
            if ("geolocation" in navigator) {
                locateBtn.textContent = "Locating...";
                locateBtn.disabled = true;

                // Using watchPosition helps because the first reading can be coarse/unstable.
                const desiredAccuracyMeters = 50; // accept once <= 50m accuracy is reported
                const maxWaitMs = 12000; // don't wait forever

                const startTime = Date.now();
                let accepted = false;
                let watchId = null;

                const updateFromCoords = (latitude, longitude, accuracyMeters) => {
                    const latlng = [latitude, longitude];

                    // Show the map container
                    reportMapElement.style.display = "block";

                    if (!reportMap) {
                        reportMap = L.map('report-map').setView(latlng, 15);
                        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                            attribution: '&copy; OpenStreetMap'
                        }).addTo(reportMap);
                    } else {
                        reportMap.setView(latlng, 15);
                    }

                    if (reportMarker) {
                        reportMarker.setLatLng(latlng);
                    } else {
                        reportMarker = L.marker(latlng, { draggable: true }).addTo(reportMap);
                        reportMarker.on('dragend', function(e) {
                            const newPos = e.target.getLatLng();
                            document.getElementById('latitude').value = newPos.lat;
                            document.getElementById('longitude').value = newPos.lng;
                            document.getElementById('manual-location').value = `${newPos.lat.toFixed(6)}, ${newPos.lng.toFixed(6)}`;
                        });
                    }

                    // Save coordinates to hidden inputs
                    document.getElementById('latitude').value = latitude;
                    document.getElementById('longitude').value = longitude;
                    // Show exact coordinates in the location field.
                    document.getElementById('manual-location').value = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;

                    // Fix for Leaflet map gray tiles when container was hidden
                    setTimeout(() => { reportMap.invalidateSize(); }, 200);

                    if (typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters)) {
                        console.log('Geolocation accuracy (m):', accuracyMeters);
                    }
                };

                watchId = navigator.geolocation.watchPosition(
                    (position) => {
                        const { latitude, longitude, accuracy } = position.coords;
                        updateFromCoords(latitude, longitude, accuracy);

                        if (!accepted) {
                            const elapsed = Date.now() - startTime;
                            const accuracyGood = typeof accuracy === 'number' && Number.isFinite(accuracy)
                                ? accuracy <= desiredAccuracyMeters
                                : false;

                            if (accuracyGood || elapsed >= maxWaitMs) {
                                accepted = true;
                                if (watchId != null) navigator.geolocation.clearWatch(watchId);
                                locateBtn.textContent = "Locate Me";
                                locateBtn.disabled = false;

                                // Optional: only alert if we got a (potentially) good fix or user waited the full duration.
                                const shownAccuracy = (typeof accuracy === 'number' && Number.isFinite(accuracy)) ? accuracy : null;
                                alert(
                                    shownAccuracy != null
                                        ? `Located: ${latitude.toFixed(6)}, ${longitude.toFixed(6)} (±${shownAccuracy.toFixed(0)}m)`
                                        : `Located: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
                                );
                            }
                        }
                    },
                    (error) => {
                        console.error("Geolocation error:", error);
                        if (watchId != null) navigator.geolocation.clearWatch(watchId);
                        locateBtn.textContent = "Locate Me";
                        locateBtn.disabled = false;
                        alert(`Geolocation failed (${error.code || "unknown"}): ${error.message || "Please enter it manually."}`);
                    },
                    {
                        enableHighAccuracy: true,
                        maximumAge: 0
                    }
                );
            } else {
                alert("Geolocation not supported.");
            }
        });
    }

    // Report Submission Handling
    const submitBtn = document.getElementById('submit-report-btn');
    if (submitBtn) {
        submitBtn.addEventListener('click', () => {
            const roadType = document.getElementById('road-type').value;
            const description = document.getElementById('description').value;
            const lat = document.getElementById('latitude').value;
            const lng = document.getElementById('longitude').value;
            const location = document.getElementById('manual-location').value;

            if (!description || !location.trim()) {
                alert("Please provide a location and description.");
                return;
            }

            // Firestore has a document size limit; Base64 images can easily exceed it.
            const MAX_IMAGE_BASE64_LENGTH = 900000; // ~safe guard for "too large" Base64 strings
            if (capturedImageBase64 && capturedImageBase64.length > MAX_IMAGE_BASE64_LENGTH) {
                alert(
                    "Image is too large to save in Firestore.\n\n" +
                    "Please upload a smaller/resized photo (or use a lighter image) and try again."
                );
                return;
            }

            const currentLat = parseFloat(lat);
            const currentLng = parseFloat(lng);
            const hasValidCoords = lat !== '' && lng !== '' &&
                Number.isFinite(currentLat) && Number.isFinite(currentLng);

            const resetSubmitUi = () => {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Report';
            };

            submitBtn.disabled = true;
            submitBtn.textContent = 'Submitting...';

            const submitReport = (report) => {
                const TIMEOUT_MS = 20000;
                const addPromise = db.collection("reports").add(report);
                const timeoutPromise = new Promise((_, reject) => {
                    setTimeout(() => reject(new Error(`Submission timed out after ${TIMEOUT_MS}ms`)), TIMEOUT_MS);
                });

                return Promise.race([addPromise, timeoutPromise]).then(() => {
                    alert("Report submitted successfully! Redirecting to status page...");
                    window.location.href = "status.html";
                }).catch((err) => {
                    console.error("Error submitting report:", err);
                    alert("Failed to submit report. Error: " + (err.message || String(err)));
                    resetSubmitUi();
                });
            };

            // --- Duplicate Detection (only when we have valid GPS coords) ---
            if (hasValidCoords) {
                const DUPLICATE_RADIUS_METERS = 30;

                submitBtn.textContent = 'Checking duplicates...';
                db.collection("reports").get().then((snapshot) => {
                    const reports = [];
                    snapshot.forEach(doc => reports.push(doc.data()));

                    let nearest = null;
                    let nearestDistance = Infinity;
                    reports.forEach((r) => {
                        if (r.coords && r.coords.lat != null && r.coords.lng != null) {
                            const distance = calculateDistance(
                                currentLat,
                                currentLng,
                                parseFloat(r.coords.lat),
                                parseFloat(r.coords.lng)
                            );
                            if (Number.isFinite(distance) && distance < nearestDistance) {
                                nearestDistance = distance;
                                nearest = r;
                            }
                        }
                    });

                    if (nearest && nearestDistance <= DUPLICATE_RADIUS_METERS) {
                        const msg =
                            `DUPLICATE DETECTED: A pothole (Report #${nearest.id}) was already reported ` +
                            `within ${DUPLICATE_RADIUS_METERS} meters.\n\n` +
                            `Nearest distance: ${nearestDistance.toFixed(1)} meters.\n\n` +
                            `Do you want to submit anyway?`;
                        const proceed = confirm(msg);
                        if (!proceed) {
                            resetSubmitUi();
                            return;
                        }
                    }

                    const report = {
                        id: Math.floor(Math.random() * 900) + 100,
                        roadType,
                        description,
                        location,
                        coords: { lat: String(lat), lng: String(lng) },
                        date: new Date().toLocaleDateString(),
                        status: "Submitted",
                        image: capturedImageBase64
                    };

                    submitBtn.textContent = 'Submitting...';
                    return submitReport(report);
                }).catch((err) => {
                    console.error("Error loading reports for duplicate check:", err);
                    alert(
                        "Could not check duplicates (Firestore read failed). " +
                        (err.message || String(err)) +
                        "\n\nCheck Firestore rules allow read on `reports`, then try again."
                    );
                    resetSubmitUi();
                });
            } else {
                const report = {
                    id: Math.floor(Math.random() * 900) + 100,
                    roadType,
                    description,
                    location,
                    coords: { lat: 0, lng: 0 },
                    date: new Date().toLocaleDateString(),
                    status: "Submitted",
                    image: capturedImageBase64
                };

                submitReport(report);
            }
        });
    }

    // Status Page Dynamic Loading
    const statusTableBody = document.getElementById('status-table-body');
    if (statusTableBody) {
        async function loadUserReports() {
            try {
                const querySnapshot = await db.collection("reports").get();
                const reports = [];
                querySnapshot.forEach((doc) => {
                    reports.push(doc.data());
                });
                
                if (reports.length === 0) {
                    statusTableBody.innerHTML = `<tr><td colspan="6" style="padding: 40px; text-align: center;">No reports.</td></tr>`;
                } else {
                    statusTableBody.innerHTML = reports.map(r => `
                        <tr style="border-bottom: 1px solid #e2e8f0;">
                            <td style="padding: 12px;">#${r.id}</td>
                            <td style="padding: 12px;">
                                ${r.image ? `<img src="${r.image}" style="width: 60px; height: 60px; object-fit: cover; border-radius: 6px;">` : 'No Image'}
                            </td>
                            <td style="padding: 12px; text-transform: capitalize;">${r.roadType}</td>
                            <td style="padding: 12px;">${r.location}</td>
                            <td style="padding: 12px;">${r.date}</td>
                            <td style="padding: 12px;">
                                <span style="color: ${getStatusColor(r.status)}; font-weight: 600; padding: 4px 8px; border-radius: 4px; background: ${getStatusBg(r.status)}">
                                    ${r.status}
                                </span>
                            </td>
                        </tr>
                    `).join('');
                }
            } catch (e) {
                console.error("Error loading status:", e);
                statusTableBody.innerHTML = `<tr><td colspan="6" style="padding: 20px; text-align: center;">Error loading reports. Check console.</td></tr>`;
            }
        }
        loadUserReports();
    }

    function getStatusColor(status) {
        switch(status) {
            case 'Submitted': return '#64748b';
            case 'Under Review': return '#f59e0b';
            case 'Assigned': return '#3b82f6';
            case 'In Progress': return '#8b5cf6';
            case 'Resolved': return '#10b981';
            default: return '#64748b';
        }
    }

    function getStatusBg(status) {
        switch(status) {
            case 'Submitted': return '#f1f5f9';
            case 'Under Review': return '#fffbeb';
            case 'Assigned': return '#eff6ff';
            case 'In Progress': return '#f5f3ff';
            case 'Resolved': return '#f0fdf4';
            default: return '#f1f5f9';
        }
    }

    // --- Helper Functions ---

    /**
     * Calculates distance between two coordinates in meters using the Haversine formula.
     */
    function calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371e3; // Earth radius in meters
        const φ1 = lat1 * Math.PI / 180;
        const φ2 = lat2 * Math.PI / 180;
        const Δφ = (lat2 - lat1) * Math.PI / 180;
        const Δλ = (lon2 - lon1) * Math.PI / 180;

        const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
                  Math.cos(φ1) * Math.cos(φ2) *
                  Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c; // Distance in meters
    }
});
