let homeSearch = document.getElementById("home-search");

if (homeSearch) {

    homeSearch.addEventListener("keypress", function(event){

        if(event.key === "Enter"){

            let value = homeSearch.value.toLowerCase().trim();

            if(["apple","banana","mango","grapes","orange","watermelon","pineapple","strawberry"].includes(value)){
                window.location.href = "fruits.html";
            }

            else if(["tomato","potato","onion","carrot","cabbage","cauliflower","brinjal","beans"].includes(value)){
                window.location.href = "vegetable.html";
            }

            else if(["milk","curd","butter","cheese","paneer","ghee","yogurt","cream"].includes(value)){
                window.location.href = "dairy.html";
            }

            else if(["bread","bun","cake","cookies","muffin","donut","croissant","pizza base"].includes(value)){
                window.location.href = "bakery.html";
            }

            else if(["rice","wheat flour","wheat","flour","sugar","salt","cooking oil","oil","toor dal","dal","tea powder","tea","coffee powder","coffee"].includes(value)){
                window.location.href = "grocery.html";
            }

            else{
                alert("Product not found!");
            }

        }

    });

}
