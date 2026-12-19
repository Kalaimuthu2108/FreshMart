// Use the Express server to open this website. All API calls use the same address.
async function api(path, data) {
    const options = data === undefined ? {} : {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    };
    const response = await fetch("/api" + path, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Request failed.");
    return result;
}

async function findProduct(name) {
    const products = await api("/products");
    return products.find(function(product) {
        return product.name.toLowerCase() === name.toLowerCase();
    });
}

// Keep the existing product cards and read their prices from MongoDB.
async function loadProductPrices() {
    const cards = document.querySelectorAll(".product-card");
    if (!cards.length) return;
    try {
        const products = await api("/products");
        cards.forEach(function(card) {
            const heading = card.querySelector("h3");
            const price = card.querySelector("p");
            if (!heading || !price) return;
            const product = products.find(function(item) {
                return item.name.toLowerCase() === heading.innerText.toLowerCase();
            });
            if (product) {
                price.textContent = price.textContent.replace(/₹\s*[\d.]+/, "₹" + product.price);
            }
        });
    } catch (error) {
        console.error("Could not load products:", error);
    }
}
loadProductPrices();

// Keep a guest cart in the browser. Signed-in carts are saved in MongoDB.
async function readCart() {
    if (localStorage.getItem("loggedInUser")) {
        const cart = await api("/users/cart");
        localStorage.setItem("cart", JSON.stringify(cart));
        return cart;
    }
    return JSON.parse(localStorage.getItem("cart")) || [];
}

async function saveCart(cart) {
    if (localStorage.getItem("loggedInUser")) {
        const items = [];
        for (const item of cart) {
            const product = item.productId ? null : await findProduct(item.name);
            const id = item.productId || product?._id;
            if (!id) throw new Error("Product not found: " + item.name);
            const unit = (item.price.split("/")[1] || "").trim();
            items.push({ product: id, quantity: item.quantity, unit: unit });
        }
        cart = await api("/users/cart", { items: items });
    }
    localStorage.setItem("cart", JSON.stringify(cart));
}

function escapeCartText(value) {
    return String(value || "").replace(/[&<>"']/g, function(char) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
}

// Compare the cart total with the signed-in user's saved budget.
async function setupBudget(total) {
    const grandTotal = document.getElementById("grand-total");
    if (!grandTotal || !localStorage.getItem("loggedInUser")) return;

    const box = document.createElement("div");
    const label = document.createElement("label");
    label.htmlFor = "shopping-budget";
    label.textContent = "Shopping budget";
    const input = document.createElement("input");
    input.id = "shopping-budget";
    input.type = "number";
    input.min = "0.01";
    input.step = "0.01";
    input.placeholder = "Enter amount in INR";
    const save = document.createElement("button");
    save.type = "button";
    save.textContent = "Save Budget";
    const message = document.createElement("p");
    message.setAttribute("aria-live", "polite");
    box.append(label, input, save, message);
    grandTotal.after(box);

    const money = new Intl.NumberFormat("en-IN", {
        style: "currency", currency: "INR",
        minimumFractionDigits: 0, maximumFractionDigits: 2
    });
    function showComparison(budget) {
        if (budget === null) {
            message.textContent = "Set a budget to compare it with your cart total.";
        } else if (Number(total.toFixed(2)) > budget) {
            message.textContent = "\u26a0\ufe0f Budget Exceeded! Your budget is " +
                money.format(budget) + ". Cart total is " + money.format(total) + ".";
        } else {
            message.textContent = "\u2705 You are within your shopping budget.";
        }
    }

    save.disabled = true;
    try {
        const result = await api("/users/budget");
        input.value = result.budget === null ? "" : String(result.budget);
        showComparison(result.budget);
    } catch (error) {
        message.textContent = error.message;
    } finally {
        save.disabled = false;
    }

    save.onclick = async function() {
        const budget = Number(input.value);
        if (!input.value || !Number.isFinite(budget) || budget < 0.01) {
            message.textContent = "Enter a positive budget.";
            return;
        }
        save.disabled = true;
        try {
            const result = await api("/users/budget", { budget: budget });
            input.value = String(result.budget);
            showComparison(result.budget);
        } catch (error) {
            message.textContent = error.message;
        } finally {
            save.disabled = false;
        }
    };
}


let buttons = document.querySelectorAll(".cart-btn");
buttons.forEach(function(button) {
    button.onclick = async function() {
        try {
            const card = button.parentElement;
            const name = card.querySelector("h3").innerText;
            const product = await findProduct(name);
            if (!product) throw new Error("Product missing from the database.");
            const cart = await readCart();
            const found = cart.find(function(item) { return item.name === name; });
            if (found) {
                found.quantity++;
                found.productId = product._id;
            } else {
                cart.push({
                    name: name, price: card.querySelector("p").innerText,
                    image: card.querySelector("img").src, quantity: 1, productId: product._id
                });
            }
            await saveCart(cart);
            window.location.href = "cart.html";
        } catch (error) {
            alert(error.message);
        }
    };
});

let container = document.getElementById("cart-container");
if (container) {
    (async function() {
        const cart = await readCart();
        let total = 0;
        cart.forEach(function(item, index) {
            const price = Number((item.price.match(/₹\s*([\d.]+)/) || [0, 0])[1]);
            const itemTotal = price * item.quantity;
            total += itemTotal;
            container.innerHTML += `
<div class="cart-item">
<img src="${escapeCartText(item.image)}" width="120">
<div class="details">
<h3>${escapeCartText(item.name)}</h3>
<p>${escapeCartText(item.price)}</p>
<div class="quantity-box">
<button class="minus-btn" data-index="${index}">-</button>
<span>${item.quantity}</span>
<button class="plus-btn" data-index="${index}">+</button>
</div>
<p>Total : ₹${itemTotal}</p>
</div>
<button class="remove-btn" data-index="${index}">Remove</button>
</div>`;
        });
        document.getElementById("grand-total").innerText = "Grand Total : ₹" + total;
        setupBudget(total);
        async function updateItem(index, action) {
            try {
                const current = await readCart();
                if (!current[index]) throw new Error("Cart changed. Refresh the page.");
                if (action === "remove") current.splice(index, 1);
                if (action === "plus") current[index].quantity++;
                if (action === "minus") {
                    if (current[index].quantity > 1) current[index].quantity--;
                    else current.splice(index, 1);
                }
                await saveCart(current);
                location.reload();
            } catch (error) { alert(error.message); }
        }
        for (const action of ["remove", "plus", "minus"]) {
            container.querySelectorAll("." + action + "-btn").forEach(function(button) {
                button.onclick = function() { updateItem(Number(button.dataset.index), action); };
            });
        }
    })().catch(function(error) { alert(error.message); });
}

let search = document.getElementById("search");

if(search){

    search.onkeyup = function(){

        let value = search.value.toLowerCase();

        let cards = document.querySelectorAll(".product-card");

        cards.forEach(function(card){

            let name = card.querySelector("h3").innerText.toLowerCase();

            if(name.includes(value)){
                card.style.display = "";
            }else{
                card.style.display = "none";
            }

        });

    };

}
let placeOrder = document.getElementById("place-order");

if (placeOrder) {

    placeOrder.onclick = async function () {

        let name = document.getElementById("name").value.trim();
        let phone = document.getElementById("phone").value.trim();
        let email = document.getElementById("email").value.trim();
        let address = document.getElementById("address").value.trim();
        let city = document.getElementById("city").value.trim();
        let pincode = document.getElementById("pincode").value.trim();

        let payment = document.querySelector('input[name="payment"]:checked');

        // Old errors clear
        document.getElementById("name-error").innerText = "";
        document.getElementById("phone-error").innerText = "";
        document.getElementById("email-error").innerText = "";
        document.getElementById("address-error").innerText = "";
        document.getElementById("city-error").innerText = "";
        document.getElementById("pincode-error").innerText = "";
        document.getElementById("payment-error").innerText = "";

        let valid = true;

        if (name === "") {
            document.getElementById("name-error").innerText = "Please enter your name";
            valid = false;
        }

        if (phone === "") {
            document.getElementById("phone-error").innerText = "Please enter your phone number";
            valid = false;
        }

        if (email === "") {
            document.getElementById("email-error").innerText = "Please enter your email";
            valid = false;
        }

        if (address === "") {
            document.getElementById("address-error").innerText = "Please enter your address";
            valid = false;
        }

        if (city === "") {
            document.getElementById("city-error").innerText = "Please enter your city";
            valid = false;
        }

        if (pincode === "") {
            document.getElementById("pincode-error").innerText = "Please enter your pincode";
            valid = false;
        }

        if (!payment) {
            document.getElementById("payment-error").innerText = "Please select a payment method";
            valid = false;
        }

        if (valid) {
            try {
                const cart = await readCart();
                if (!cart.length) throw new Error("Your cart is empty.");
                const items = [];
                for (const item of cart) {
                    const product = await findProduct(item.name);
                    if (!product) throw new Error("Product not found: " + item.name);
                    items.push({ product: product._id, quantity: item.quantity });
                }
                const order = await api("/orders", {
                    customerName: name, email: email, address: address,
                    phone: phone, city: city, pincode: pincode,
                    paymentMethod: payment.id, items: items
                });
                localStorage.setItem("lastOrderId", order._id);
                alert("Order ID: " + order._id + "\nSave this ID to track your order.");
                localStorage.removeItem("cart");
                window.location.href = "success.html";
            } catch (error) {
                alert(error.message);
            }
        }

    };

}

let registerBtn = document.getElementById("register-btn");
if (registerBtn) {
    registerBtn.onclick = async function() {
        const name = document.getElementById("reg-name").value.trim();
        const email = document.getElementById("reg-email").value.trim();
        const password = document.getElementById("reg-password").value.trim();
        const confirm = document.getElementById("reg-confirm").value.trim();
        const fields = ["name", "email", "password", "confirm"];
        fields.forEach(function(field) {
            document.getElementById("reg-" + field + "-error").innerText = "";
        });
        let valid = true;
        [name, email, password, confirm].forEach(function(value, index) {
            if (!value) {
                document.getElementById("reg-" + fields[index] + "-error").innerText = "This field is required";
                valid = false;
            }
        });
        if (password && confirm && password !== confirm) {
            document.getElementById("reg-confirm-error").innerText = "Passwords do not match";
            valid = false;
        }
        if (!valid) return;
        try {
            await api("/users/register", { name: name, email: email, password: password });
            alert("Registration successful!");
            window.location.href = "login.html";
        } catch (error) {
            alert(error.message);
        }
    };
}

let loginBtn = document.getElementById("login-btn");
if (loginBtn) {
    loginBtn.onclick = async function() {
        const email = document.getElementById("login-email").value.trim();
        const password = document.getElementById("login-password").value.trim();
        document.getElementById("login-email-error").innerText = email ? "" : "Please enter your email";
        document.getElementById("login-password-error").innerText = password ? "" : "Please enter your password";
        if (!email || !password) return;
        try {
            const guestCart = localStorage.getItem("loggedInUser") ? [] : (JSON.parse(localStorage.getItem("cart")) || []);
            const user = await api("/users/login", { email: email, password: password });
            localStorage.setItem("loggedInUser", JSON.stringify({
                id: user.id, name: user.name, email: user.email
            }));
            const savedCart = await api("/users/cart");
            if (!savedCart.length && guestCart.length) await saveCart(guestCart);
            else localStorage.setItem("cart", JSON.stringify(savedCart));
            alert("Login successful! Welcome " + user.name);
            window.location.href = "index.html";
        } catch (error) {
            alert(error.message);
        }
    };
}

let cartCount = document.getElementById("cart-count");

if(cartCount){

    let cart = JSON.parse(localStorage.getItem("cart")) || [];

    cartCount.innerText = cart.length;

}
let hearts = document.querySelectorAll(".wishlist-btn");
let wishlist = JSON.parse(localStorage.getItem("wishlist")) || [];

hearts.forEach(function(heart){

    let card = heart.parentElement;
    let name = card.querySelector("h3").innerText;

    let found = wishlist.find(function(item){
        return item.name === name;
    });

    if(found){
        heart.classList.remove("fa-regular");
        heart.classList.add("fa-solid");
        heart.classList.add("active");
    }

});

hearts.forEach(function(heart){

    heart.onclick = function(){

        let card = heart.parentElement;

        let name = card.querySelector("h3").innerText;
        let price = card.querySelector("p").innerText;
        let image = card.querySelector("img").src;

        let wishlist = JSON.parse(localStorage.getItem("wishlist")) || [];

        let found = wishlist.find(function(item){
            return item.name === name;
        });

        if(found){

            wishlist = wishlist.filter(function(item){
                return item.name !== name;
            });

            heart.classList.remove("active");
            heart.classList.remove("fa-solid");
            heart.classList.add("fa-regular");

        }else{

            wishlist.push({
                name: name,
                price: price,
                image: image
            });

            heart.classList.add("active");
            heart.classList.remove("fa-regular");
            heart.classList.add("fa-solid");

        }

        localStorage.setItem("wishlist", JSON.stringify(wishlist));

    };

});
let wishlistContainer = document.getElementById("wishlist-container");

if (wishlistContainer) {

    let wishlist = JSON.parse(localStorage.getItem("wishlist")) || [];

    if (wishlist.length === 0) {

        wishlistContainer.innerHTML = "<h2>Your Wishlist is Empty ❤️</h2>";

    } else {

        wishlist.forEach(function(item, index){

            wishlistContainer.innerHTML += `

            <div class="product-card">

                <img src="${item.image}" alt="${item.name}">

                <h3>${item.name}</h3>

                <p>${item.price}</p>

                <button class="remove-btn" data-index="${index}">
                    Remove
                </button>

            </div>

            `;

        });

    }

}
document.addEventListener("click", function(e){

    if(e.target.classList.contains("remove-btn") && wishlistContainer){

        let index = e.target.dataset.index;

        let wishlist = JSON.parse(localStorage.getItem("wishlist")) || [];

        wishlist.splice(index, 1);

        localStorage.setItem("wishlist", JSON.stringify(wishlist));

        location.reload();

    }

});
// Reviews are saved in MongoDB.
let reviewBtn = document.getElementById("review-btn");
if (reviewBtn) {
    displayReviews();
    reviewBtn.onclick = async function() {
        const name = document.getElementById("review-name").value.trim();
        const stars = document.getElementById("review-rating").value;
        const comment = document.getElementById("review-text").value.trim();
        const rating = (stars.match(/⭐/g) || []).length;
        if (!name || !rating || !comment) {
            alert("Please fill all fields");
            return;
        }
        try {
            await api("/reviews", { name: name, rating: rating, comment: comment });
            document.getElementById("review-name").value = "";
            document.getElementById("review-rating").value = "";
            document.getElementById("review-text").value = "";
            await displayReviews();
        } catch (error) {
            alert(error.message);
        }
    };
}

async function displayReviews() {
    const list = document.getElementById("review-list");
    if (!list) return;
    try {
        const reviews = await api("/reviews");
        list.textContent = "";
        if (!reviews.length) {
            const empty = document.createElement("p");
            empty.textContent = "No reviews yet. Be the first to review!";
            list.appendChild(empty);
        }
        reviews.forEach(function(review) {
            const card = document.createElement("div");
            card.className = "review-card";
            const stars = document.createElement("h3");
            stars.textContent = "⭐".repeat(review.rating);
            const comment = document.createElement("p");
            comment.textContent = review.comment;
            const name = document.createElement("h4");
            name.textContent = "- " + review.name;
            card.append(stars, comment, name);
            list.appendChild(card);
        });
    } catch (error) {
        list.textContent = "Could not load reviews. Check the backend.";
    }
}

let payments = document.querySelectorAll("input[name='payment']");
let upiBox = document.getElementById("upi-box");
let cardBox = document.getElementById("card-box");

if (payments.length > 0) {

    payments.forEach(function(payment){

        payment.onchange = function(){

            upiBox.style.display = "none";
            cardBox.style.display = "none";

            if(this.value === "upi"){
                upiBox.style.display = "block";
            }

            if(this.value === "card"){
                cardBox.style.display = "block";
            }

        };

    });

}


const logout = document.querySelector(".logout-btn");
if (logout) {
    logout.addEventListener("click", async function(event) {
        event.preventDefault();
        try {
            await api("/users/logout", {});
            localStorage.removeItem("loggedInUser");
            localStorage.removeItem("cart");
            window.location.href = "login.html";
        } catch (error) {
            alert(error.message);
        }
    });
}

async function loadProfile() {
    const details = document.querySelector(".profile-container .details");
    if (!details) return;
    const rows = details.querySelectorAll("p");
    const card = document.querySelector(".track-btn")?.closest(".card");
    const count = card?.querySelector("span");

    function showDetails(values) {
        rows.forEach(function(row, index) {
            const label = row.querySelector("strong");
            if (!label) return;
            while (label.nextSibling) label.nextSibling.remove();
            label.after(document.createTextNode(" " + values[index]));
        });
    }

    showDetails(["Guest", "—", "—", "—"]);
    if (count) count.textContent = "0";
    try {
        const profile = await api("/users/me");
        showDetails([profile.name, profile.email, profile.phone || "—", profile.address || "—"]);
        if (count) count.textContent = String(profile.orders.length);
        if (card) {
            const list = document.createElement("div");
            list.className = "profile-order-ids";
            profile.orders.forEach(function(order) {
                const line = document.createElement("p");
                line.textContent = "Order ID: " + order.id + " ";
                const link = document.createElement("a");
                link.href = "track-order.html?id=" + encodeURIComponent(order.id);
                link.textContent = "Track";
                line.appendChild(link);
                list.appendChild(line);
            });
            card.querySelector(".track-btn").before(list);
        }
    } catch (error) {
        // An expired or missing session displays the guest profile.
    }
}
loadProfile();

const trackBtn = document.getElementById("track-btn");
if (trackBtn) {
    const input = document.getElementById("order-id");
    const result = document.getElementById("tracking-result");
    const stages = ["Received", "Preparing", "Shipped", "Delivered"];

    async function trackOrder() {
        const id = input.value.trim();
        result.textContent = "";
        if (!id) {
            result.textContent = "Enter an order ID.";
            return;
        }
        result.textContent = "Checking order...";
        try {
            const order = await api("/orders/" + encodeURIComponent(id));
            result.textContent = "";
            const status = document.createElement("p");
            status.textContent = "Current status: " + order.status;
            result.appendChild(status);

            if (order.createdAt) {
                const date = new Date(order.createdAt);
                if (!Number.isNaN(date.getTime())) {
                    const placed = document.createElement("p");
                    placed.textContent = "Order date: " + date.toLocaleDateString();
                    result.appendChild(placed);
                }
            }

            const current = stages.findIndex(function(stage) {
                return stage.toLowerCase() === String(order.status).toLowerCase();
            });
            if (current >= 0) {
                const progress = document.createElement("ol");
                stages.forEach(function(stage, index) {
                    const step = document.createElement("li");
                    const state = index < current ? "Completed" : index === current ? "Current" : "Pending";
                    step.textContent = stage + " — " + state;
                    if (index === current) step.setAttribute("aria-current", "step");
                    progress.appendChild(step);
                });
                result.appendChild(progress);
            }
        } catch (error) {
            result.textContent = error.message;
        }
    }

    trackBtn.onclick = trackOrder;
    const orderId = new URLSearchParams(window.location.search).get("id");
    if (orderId) {
        input.value = orderId;
        trackOrder();
    }
}
