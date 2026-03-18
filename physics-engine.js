 class Vector {
    constructor(x, y) {
        this.x = x;
        this.y = y;
    }

    add(v) {
        return new Vector(this.x + v.x, this.y + v.y);
    }

    sub(v) {
        return new Vector(this.x - v.x, this.y - v.y);
    }

    mult(s) {
        return new Vector(this.x * s, this.y * s);
    }

    div(s) {
        if (s === 0) return new Vector(0, 0);
        return new Vector(this.x / s, this.y / s);
    }

    mag() {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }

    magSq() {
        return this.x * this.x + this.y * this.y;
    }

    normalize() {
        const m = this.mag();
        if (m === 0) return new Vector(0, 0);
        return this.div(m);
    }

    dot(v) {
        return this.x * v.x + this.y * v.y;
    }

    cross(v) {
        return this.x * v.y - this.y * v.x;
    }

    distance(v) {
        return this.sub(v).mag();
    }

    rotate(angle) {
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        return new Vector(this.x * cos - this.y * sin, this.x * sin + this.y * cos);
    }

    copy() {
        return new Vector(this.x, this.y);
    }
}

 class Body {

    constructor(options = {}) {

        this.id                     = Math.random();
        this.position               = new Vector(Body.ParseRange(options.x), Body.ParseRange(options.y));
        this.velocity               = new Vector(0, 0);
        this.acceleration           = new Vector(0, 0);
        this.angle                  = 0;
        this.angularVelocity        = 0;
        this.angularAcceleration    = 0;

        this.mass           = Body.ParseRange(options.mass, 10);
        this.isStatic       = options.isStatic || false;
        this.inverseMass    = this.isStatic || this.mass === 0 ? 0 : 1 / this.mass;

        this.restitution    = Body.ParseRange(options.bounce, 0.95);
        this.friction       = Body.ParseRange(options.friction, 0.5);
        this.gravityScale   = Body.ParseRange(options.gravity, 1);
        this.staticFriction = 0.3;

        this.inertia = 0;
        this.inverseInertia = 0;

        this.color = options.color || `hsl(${Math.random() * 360}, 70%, 60%)`;
        
        if (options.image) {

            if (typeof options.image === 'string') {
                this.image = new Image();
                this.image.src = options.image;
            } else 
                this.image = options.image;
            
        }
    }

    applyForce(force) {
        if (this.isStatic) return;
        this.acceleration = this.acceleration.add(force.mult(this.inverseMass));
    }

    static ParseRange(val, defaultVal = 0) {

        if(val == undefined || val == null) return defaultVal;
        else if (Array.isArray(val) && val.length === 2) return Math.random() * (val[1] - val[0]) + val[0];
        else return val;
    }

}

 class Circle extends Body {
    constructor(options = {}) {

        super(options);
        this.radius = Body.ParseRange(options.radius, 20);

        this.inertia = 0.5 * this.mass * this.radius * this.radius;
        this.inverseInertia = this.isStatic || this.inertia === 0 ? 0 : 1 / this.inertia;
    }

    getVertices() {
        return [];
    }

    getAABB() {
        return {
            min: new Vector(this.position.x - this.radius, this.position.y - this.radius),
            max: new Vector(this.position.x + this.radius, this.position.y + this.radius)
        };
    }

    containsPoint(point) {
        return this.position.distance(point) <= this.radius;
    }
}

 class Box extends Body {
    constructor(options = {}) {

        super(options);
        this.width = Body.ParseRange(options.width, 50);
        this.height = Body.ParseRange(options.height, 50);

        // Inertia for a rectangle: (1/12) * m * (w^2 + h^2)
        this.inertia = (1 / 12) * this.mass * (this.width * this.width + this.height * this.height);
        this.inverseInertia = this.isStatic || this.inertia === 0 ? 0 : 1 / this.inertia;
    }

    getVertices() {
        const hw = this.width / 2;
        const hh = this.height / 2;

        // Local vertices
        const vertices = [
            new Vector(-hw, -hh),
            new Vector(hw, -hh),
            new Vector(hw, hh),
            new Vector(-hw, hh)
        ];

        // Rotate and translate
        return vertices.map(v => v.rotate(this.angle).add(this.position));
    }

    getAABB() {
        const vertices = this.getVertices();
        let minX = Number.MAX_VALUE;
        let minY = Number.MAX_VALUE;
        let maxX = -Number.MAX_VALUE;
        let maxY = -Number.MAX_VALUE;

        for (const v of vertices) {
            if (v.x < minX) minX = v.x;
            if (v.y < minY) minY = v.y;
            if (v.x > maxX) maxX = v.x;
            if (v.y > maxY) maxY = v.y;
        }

        return {
            min: new Vector(minX, minY),
            max: new Vector(maxX, maxY)
        };
    }

    containsPoint(point) {
        // Transform point to local space
        const local = point.sub(this.position).rotate(-this.angle);
        return Math.abs(local.x) <= this.width / 2 && Math.abs(local.y) <= this.height / 2;
    }
}

 class Collision {

    static check(bodyA, bodyB) {
        if (bodyA instanceof Circle && bodyB instanceof Circle) return Collision.intersectCircles(bodyA, bodyB);
        else if (bodyA instanceof Box && bodyB instanceof Box) return Collision.intersectPolygons(bodyA, bodyB);
        else if (bodyA instanceof Circle && bodyB instanceof Box) return Collision.intersectCirclePolygon(bodyA, bodyB);
        else if (bodyA instanceof Box && bodyB instanceof Circle) {

            const m = Collision.intersectCirclePolygon(bodyB, bodyA);

            if (m) {
                m.normal = m.normal.mult(-1);
                const temp = m.bodyA;
                m.bodyA = m.bodyB;
                m.bodyB = temp;
            }

            return m;
        }

        return null;
    }

    static intersectCircles(a, b) {
        const normal = b.position.sub(a.position);
        const distSq = normal.magSq();
        const radiusSum = a.radius + b.radius;

        if (distSq >= radiusSum * radiusSum) {
            return null;
        }

        const distance = Math.sqrt(distSq);

        let n;
        if (distance === 0) {
            n = new Vector(1, 0);
        } else {
            n = normal.div(distance);
        }

        return {
            bodyA: a,
            bodyB: b,
            normal: n,
            depth: radiusSum - distance,
            contact1: a.position.add(n.mult(a.radius)),
            contactCount: 1
        };
    }

    static intersectPolygons(a, b) {
        const verticesA = a.getVertices();
        const verticesB = b.getVertices();

        let normal = new Vector(0, 0);
        let depth = Number.MAX_VALUE;

        // Check axes of A
        for (let i = 0; i < verticesA.length; i++) {
            const v1 = verticesA[i];
            const v2 = verticesA[(i + 1) % verticesA.length];
            const edge = v2.sub(v1);
            const axis = new Vector(-edge.y, edge.x).normalize();

            const [minA, maxA] = Collision.projectVertices(verticesA, axis);
            const [minB, maxB] = Collision.projectVertices(verticesB, axis);

            if (minA >= maxB || minB >= maxA) {
                return null; // Separating axis found
            }

            const axisDepth = Math.min(maxB - minA, maxA - minB);
            if (axisDepth < depth) {
                depth = axisDepth;
                normal = axis;
            }
        }

        // Check axes of B
        for (let i = 0; i < verticesB.length; i++) {
            const v1 = verticesB[i];
            const v2 = verticesB[(i + 1) % verticesB.length];
            const edge = v2.sub(v1);
            const axis = new Vector(-edge.y, edge.x).normalize();

            const [minA, maxA] = Collision.projectVertices(verticesA, axis);
            const [minB, maxB] = Collision.projectVertices(verticesB, axis);

            if (minA >= maxB || minB >= maxA) {
                return null;
            }

            const axisDepth = Math.min(maxB - minA, maxA - minB);
            if (axisDepth < depth) {
                depth = axisDepth;
                normal = axis;
            }
        }

        const direction = b.position.sub(a.position);
        if (direction.dot(normal) < 0) {
            normal = normal.mult(-1);
        }

        // Find contact points
        const contacts = [];
        for (const v of verticesA) {
            if (b.containsPoint(v)) {
                contacts.push(v);
            }
        }
        for (const v of verticesB) {
            if (a.containsPoint(v)) {
                contacts.push(v);
            }
        }

        let contactPoint;
        if (contacts.length > 0) {
            let sumX = 0;
            let sumY = 0;
            for (const c of contacts) {
                sumX += c.x;
                sumY += c.y;
            }
            contactPoint = new Vector(sumX / contacts.length, sumY / contacts.length);
        } else {
            contactPoint = b.position.sub(normal.mult(depth));
        }

        return {
            bodyA: a,
            bodyB: b,
            normal: normal,
            depth: depth,
            contact1: contactPoint,
            contactCount: 1
        };
    }

    static intersectCirclePolygon(circle, box) {
        const vertices = box.getVertices();
        let normal = new Vector(0, 0);
        let depth = Number.MAX_VALUE;

        // Axes of the polygon
        for (let i = 0; i < vertices.length; i++) {
            const v1 = vertices[i];
            const v2 = vertices[(i + 1) % vertices.length];
            const edge = v2.sub(v1);
            const axis = new Vector(-edge.y, edge.x).normalize();

            const [minA, maxA] = Collision.projectVertices(vertices, axis);
            const [minB, maxB] = Collision.projectCircle(circle, axis);

            if (minA >= maxB || minB >= maxA) return null;

            const axisDepth = Math.min(maxB - minA, maxA - minB);
            if (axisDepth < depth) {
                depth = axisDepth;
                normal = axis;
            }
        }

        // Axis from closest vertex to circle center
        let closestVertex = vertices[0];
        let minDistSq = Number.MAX_VALUE;
        for (const v of vertices) {
            const distSq = circle.position.sub(v).magSq();
            if (distSq < minDistSq) {
                minDistSq = distSq;
                closestVertex = v;
            }
        }

        const axis = circle.position.sub(closestVertex).normalize();
        const [minA, maxA] = Collision.projectVertices(vertices, axis);
        const [minB, maxB] = Collision.projectCircle(circle, axis);

        if (minA >= maxB || minB >= maxA) return null;

        const axisDepth = Math.min(maxB - minA, maxA - minB);
        if (axisDepth < depth) {
            depth = axisDepth;
            normal = axis;
        }

        const direction = box.position.sub(circle.position);
        if (direction.dot(normal) < 0) {
            normal = normal.mult(-1);
        }

        return {
            bodyA: circle,
            bodyB: box,
            normal: normal,
            depth: depth,
            contact1: circle.position.add(normal.mult(circle.radius)),
            contactCount: 1
        };
    }

    static projectVertices(vertices, axis) {
        let min = Number.MAX_VALUE;
        let max = -Number.MAX_VALUE;

        for (const v of vertices) {
            const proj = v.dot(axis);
            if (proj < min) min = proj;
            if (proj > max) max = proj;
        }
        return [min, max];
    }

    static projectCircle(circle, axis) {
        const centerProj = circle.position.dot(axis);
        return [centerProj - circle.radius, centerProj + circle.radius];
    }

}

 class World {

    constructor(canvas, width, height) {
        
        this.canvas = document.querySelector(canvas);
        if (!this.canvas) throw new Error("Canvas not found");
        
        this.ctx = this.canvas.getContext('2d');
        this.bodies = [];
        this.gravity = new Vector(0, 9.81 * 80);
        this.width = width;
        this.height = height;

        this.canvas.width = width;
        this.canvas.height = height;

        this.draggedBody = null;
        this.dragOffset = new Vector(0, 0);
        this.dragVelocity = new Vector(0, 0);
        
        this.lastTime = 0;

        // Bind methods
        this.resize = this.resize.bind(this);
        this.animate = this.animate.bind(this);
        this.getMousePos = this.getMousePos.bind(this);

        window.addEventListener('resize', this.resize);

        window.addEventListener('mousedown', (e) => this.startDrag(this.getMousePos(e)));
        window.addEventListener('mousemove', (e) => this.updateDrag(this.getMousePos(e)));
        window.addEventListener('mouseup', () => this.endDrag());

        // Touch support
        window.addEventListener('touchstart', (e) => {
            this.startDrag(new Vector(e.touches[0].clientX, e.touches[0].clientY));
        }, { passive: false });

        window.addEventListener('touchmove', (e) => {
            e.preventDefault();
            this.updateDrag(new Vector(e.touches[0].clientX, e.touches[0].clientY));
        }, { passive: false });

        window.addEventListener('touchend', () => this.endDrag());
        
        // Start loop
        requestAnimationFrame(this.animate);
    }

    addBody(body) {
        this.bodies.push(body);
    }

    clear() {
        this.bodies = [];
    }

    update(deltaTime) {
        // 1. Apply Forces (Gravity)
        for (const body of this.bodies) {
            if (body.isStatic || body === this.draggedBody) continue;
            
            // Apply gravity scaled by the body's gravityScale
            const bodyGravity = this.gravity.mult(body.gravityScale);
            body.acceleration = body.acceleration.add(bodyGravity);
        }

        // 2. Integrate
        for (const body of this.bodies) {
            if (body.isStatic) {
                body.velocity = new Vector(0, 0);
                body.angularVelocity = 0;
                continue;
            }

            if (body === this.draggedBody) {
                body.velocity = this.dragVelocity;
                body.angularVelocity = 0;
                continue;
            }

            // Update velocity
            body.velocity = body.velocity.add(body.acceleration.mult(deltaTime));

            // Apply friction
            body.velocity = body.velocity.mult(1 - body.friction * deltaTime);
            body.angularVelocity *= (1 - body.friction * deltaTime);

            // Update position
            body.position = body.position.add(body.velocity.mult(deltaTime));

            // Update rotation
            body.angularVelocity += body.angularAcceleration * deltaTime;
            body.angle += body.angularVelocity * deltaTime;

            // Reset acceleration
            body.acceleration = new Vector(0, 0);
            body.angularAcceleration = 0;
        }

        // 3. Collision Detection & Resolution
        const iterations = 4;
        for (let k = 0; k < iterations; k++) {
            // Body vs Body
            for (let i = 0; i < this.bodies.length; i++) {
                for (let j = i + 1; j < this.bodies.length; j++) {
                    const bodyA = this.bodies[i];
                    const bodyB = this.bodies[j];

                    if (bodyA.isStatic && bodyB.isStatic) continue;

                    // AABB check
                    const aabbA = bodyA.getAABB();
                    const aabbB = bodyB.getAABB();
                    if (aabbA.max.x < aabbB.min.x || aabbA.min.x > aabbB.max.x ||
                        aabbA.max.y < aabbB.min.y || aabbA.min.y > aabbB.max.y) {
                        continue;
                    }

                    const manifold = Collision.check(bodyA, bodyB);
                    if (manifold) {
                        this.resolveCollision(manifold);
                        this.positionalCorrection(manifold);
                    }
                }
            }

            // Boundary Constraints
            for (const body of this.bodies) {
                this.constrainBody(body);
            }
        }
    }

    resolveCollision(m) {
        const { bodyA, bodyB, normal, contact1 } = m;

        const ra = contact1.sub(bodyA.position);
        const rb = contact1.sub(bodyB.position);

        const rvB = bodyB.velocity.add(new Vector(-bodyB.angularVelocity * rb.y, bodyB.angularVelocity * rb.x));
        const rvA = bodyA.velocity.add(new Vector(-bodyA.angularVelocity * ra.y, bodyA.angularVelocity * ra.x));
        const rv = rvB.sub(rvA);

        const velAlongNormal = rv.dot(normal);

        if (velAlongNormal > 0) return;

        const e = (bodyA.restitution + bodyB.restitution) / 2;

        const invMassA = bodyA === this.draggedBody ? 0 : bodyA.inverseMass;
        const invMassB = bodyB === this.draggedBody ? 0 : bodyB.inverseMass;
        const invInertiaA = bodyA === this.draggedBody ? 0 : bodyA.inverseInertia;
        const invInertiaB = bodyB === this.draggedBody ? 0 : bodyB.inverseInertia;

        const raCrossN = ra.cross(normal);
        const rbCrossN = rb.cross(normal);
        const invMassSum = invMassA + invMassB +
            (raCrossN * raCrossN) * invInertiaA +
            (rbCrossN * rbCrossN) * invInertiaB;

        let j = -(1 + e) * velAlongNormal;
        j /= invMassSum;

        const impulse = normal.mult(j);

        if (!bodyA.isStatic && bodyA !== this.draggedBody) {
            bodyA.velocity = bodyA.velocity.sub(impulse.mult(invMassA));
            bodyA.angularVelocity -= ra.cross(impulse) * invInertiaA;
        }
        if (!bodyB.isStatic && bodyB !== this.draggedBody) {
            bodyB.velocity = bodyB.velocity.add(impulse.mult(invMassB));
            bodyB.angularVelocity += rb.cross(impulse) * invInertiaB;
        }

        // Friction
        const rvB_f = bodyB.velocity.add(new Vector(-bodyB.angularVelocity * rb.y, bodyB.angularVelocity * rb.x));
        const rvA_f = bodyA.velocity.add(new Vector(-bodyA.angularVelocity * ra.y, bodyA.angularVelocity * ra.x));
        const rv_f = rvB_f.sub(rvA_f);

        let tangent = rv_f.sub(normal.mult(rv_f.dot(normal)));
        tangent = tangent.normalize();

        const raCrossT = ra.cross(tangent);
        const rbCrossT = rb.cross(tangent);
        const invMassSumT = invMassA + invMassB +
            (raCrossT * raCrossT) * invInertiaA +
            (rbCrossT * rbCrossT) * invInertiaB;

        let jt = -rv_f.dot(tangent);
        jt /= invMassSumT;

        const mu = Math.sqrt(bodyA.friction * bodyA.friction + bodyB.friction * bodyB.friction);

        let frictionImpulse;
        if (Math.abs(jt) < j * bodyA.staticFriction) {
            frictionImpulse = tangent.mult(jt);
        } else {
            frictionImpulse = tangent.mult(-j * mu);
        }

        if (!bodyA.isStatic && bodyA !== this.draggedBody) {
            bodyA.velocity = bodyA.velocity.sub(frictionImpulse.mult(invMassA));
            bodyA.angularVelocity -= ra.cross(frictionImpulse) * invInertiaA;
        }
        if (!bodyB.isStatic && bodyB !== this.draggedBody) {
            bodyB.velocity = bodyB.velocity.add(frictionImpulse.mult(invMassB));
            bodyB.angularVelocity += rb.cross(frictionImpulse) * invInertiaB;
        }
    }

    positionalCorrection(m) {
        const percent = 0.2;
        const slop = 0.01;
        const { bodyA, bodyB, normal, depth } = m;

        const invMassA = bodyA === this.draggedBody ? 0 : bodyA.inverseMass;
        const invMassB = bodyB === this.draggedBody ? 0 : bodyB.inverseMass;

        if (invMassA + invMassB === 0) return;

        const correction = normal.mult(Math.max(depth - slop, 0) / (invMassA + invMassB) * percent);

        if (!bodyA.isStatic && bodyA !== this.draggedBody) {
            bodyA.position = bodyA.position.sub(correction.mult(invMassA));
        }
        if (!bodyB.isStatic && bodyB !== this.draggedBody) {
            bodyB.position = bodyB.position.add(correction.mult(invMassB));
        }
    }

    constrainBody(body) {
        if (body.isStatic || body === this.draggedBody) return;

        const restitution = body.restitution;
        const friction = body.friction;

        // Improved Wall Collisions
        // Instead of just clamping position, we reflect velocity and apply friction
        // This simulates hitting a static wall with infinite mass

        if (body instanceof Circle) {
            // Floor
            if (body.position.y + body.radius > this.height) {
                body.position.y = this.height - body.radius;
                if (body.velocity.y > 0) {
                    body.velocity.y *= -restitution;
                    body.velocity.x *= (1 - friction); // Apply friction on floor
                    // Simple angular friction
                    body.angularVelocity *= (1 - friction);
                }
            }
            // Ceiling
            if (body.position.y - body.radius < 0) {
                body.position.y = body.radius;
                if (body.velocity.y < 0) {
                    body.velocity.y *= -restitution;
                    body.velocity.x *= (1 - friction);
                }
            }
            // Right Wall
            if (body.position.x + body.radius > this.width) {
                body.position.x = this.width - body.radius;
                if (body.velocity.x > 0) {
                    body.velocity.x *= -restitution;
                    body.velocity.y *= (1 - friction);
                }
            }
            // Left Wall
            if (body.position.x - body.radius < 0) {
                body.position.x = body.radius;
                if (body.velocity.x < 0) {
                    body.velocity.x *= -restitution;
                    body.velocity.y *= (1 - friction);
                }
            }
        } else if (body instanceof Box) {
            const aabb = body.getAABB();

            // Floor
            if (aabb.max.y > this.height) {
                const diff = aabb.max.y - this.height;
                body.position.y -= diff;
                if (body.velocity.y > 0) {
                    body.velocity.y *= -restitution;
                    body.velocity.x *= (1 - friction);
                    body.angularVelocity *= (1 - friction);
                }
            }
            // Ceiling
            if (aabb.min.y < 0) {
                const diff = -aabb.min.y;
                body.position.y += diff;
                if (body.velocity.y < 0) {
                    body.velocity.y *= -restitution;
                    body.velocity.x *= (1 - friction);
                }
            }
            // Right Wall
            if (aabb.max.x > this.width) {
                const diff = aabb.max.x - this.width;
                body.position.x -= diff;
                if (body.velocity.x > 0) {
                    body.velocity.x *= -restitution;
                    body.velocity.y *= (1 - friction);
                }
            }
            // Left Wall
            if (aabb.min.x < 0) {
                const diff = -aabb.min.x;
                body.position.x += diff;
                if (body.velocity.x < 0) {
                    body.velocity.x *= -restitution;
                    body.velocity.y *= (1 - friction);
                }
            }
        }
    }

    getBodyAt(point) {
        for (let i = this.bodies.length - 1; i >= 0; i--) {
            const body = this.bodies[i];
            if (body.isStatic) continue;

            if (body instanceof Circle) {
                if (body.position.distance(point) <= body.radius) {
                    return body;
                }
            } else if (body instanceof Box) {
                const local = point.sub(body.position).rotate(-body.angle);
                if (Math.abs(local.x) <= body.width / 2 && Math.abs(local.y) <= body.height / 2) {
                    return body;
                }
            }
        }
        return null;
    }

    startDrag(point) {
        const body = this.getBodyAt(point);
        if (body) {
            this.draggedBody = body;
            this.dragOffset = body.position.sub(point);
            body.velocity = new Vector(0, 0);
            body.angularVelocity = 0;
            this.dragVelocity = new Vector(0, 0);
            this.canvas.style.cursor = 'grabbing';
        }
    }

    updateDrag(point) {

         if (!this.draggedBody) {
            const body = this.getBodyAt(point);
            this.canvas.style.cursor = body ? 'grab' : 'default';
        }

        if (this.draggedBody) {

            let newPos = point.add(this.dragOffset);

            // Clamp to world bounds
            if (this.draggedBody instanceof Circle) {
                const r = this.draggedBody.radius;
                if (newPos.x < r) newPos.x = r;
                if (newPos.x > this.width - r) newPos.x = this.width - r;
                if (newPos.y < r) newPos.y = r;
                if (newPos.y > this.height - r) newPos.y = this.height - r;
            } else if (this.draggedBody instanceof Box) {
                const hw = this.draggedBody.width / 2;
                const hh = this.draggedBody.height / 2;
                if (newPos.x < hw) newPos.x = hw;
                if (newPos.x > this.width - hw) newPos.x = this.width - hw;
                if (newPos.y < hh) newPos.y = hh;
                if (newPos.y > this.height - hh) newPos.y = this.height - hh;
            }

            // Stronger Throw Logic
            // We calculate velocity based on position change
            const rawVel = newPos.sub(this.draggedBody.position).mult(50); // Increased multiplier for stronger throw
            
            // Less smoothing (0.5 instead of 0.7) makes it more responsive to quick flicks
            this.dragVelocity = this.dragVelocity.mult(0.5).add(rawVel.mult(0.5));

            this.draggedBody.position = newPos;
            this.draggedBody.angularVelocity = 0;
        }
    }

    endDrag() {
        if (this.draggedBody) this.draggedBody.velocity = this.dragVelocity;
        this.draggedBody = null;
        this.dragVelocity = new Vector(0, 0);
        this.canvas.style.cursor = 'default'; 
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.width = this.canvas.width;
        this.height = this.canvas.height;
        
        // Update floor if it exists
        if (this.bodies.length > 0 && this.bodies[0].isStatic) {
            this.bodies[0].position.x = this.width / 2;
            this.bodies[0].position.y = this.height + 40;
            this.bodies[0].width = this.width;
        }
    }

    getMousePos(e) {
        return new Vector(e.clientX, e.clientY);
    }

    animate(time) {
        if (!this.lastTime) this.lastTime = time;
        const dt = Math.min((time - this.lastTime) / 1000, 0.05); // Cap delta time
        this.lastTime = time;

        // Update Physics
        this.update(dt);

        // Render
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        for (const body of this.bodies) {
            this.ctx.save();
            this.ctx.translate(body.position.x, body.position.y);
            this.ctx.rotate(body.angle);

            // Draw Image if available
            if (body.image && body.image.complete && body.image.naturalHeight !== 0) {
                let w, h;
                if (body instanceof Box) {
                    w = body.width;
                    h = body.height;
                } else if (body instanceof Circle) {
                    w = body.radius * 2;
                    h = body.radius * 2;
                }
                this.ctx.drawImage(body.image, -w / 2, -h / 2, w, h);
            } else {
                // Fallback rendering
                if (body instanceof Circle) {
                    this.ctx.beginPath();
                    this.ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
                    this.ctx.fillStyle = body.color;
                    this.ctx.fill();
                    this.ctx.strokeStyle = 'rgba(255,255,255,0.3)';
                    this.ctx.lineWidth = 2;
                    this.ctx.stroke();

                } else if (body instanceof Box) {
                    this.ctx.fillStyle = body.color;
                    this.ctx.fillRect(-body.width / 2, -body.height / 2, body.width, body.height);
                    this.ctx.strokeStyle = 'rgba(255,255,255,0.3)';
                    this.ctx.lineWidth = 2;
                    this.ctx.strokeRect(-body.width / 2, -body.height / 2, body.width, body.height);
                }
            }

            this.ctx.restore();
        }

        requestAnimationFrame(this.animate);
    }
}
