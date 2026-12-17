---
layout: default
title: "Scott Ireton"
---
<section class="title-block">
  <div class="kicker">Home</div>
  <h1 class="display">Trips, recipes and a few side projects</h1>
  <div class="title-rule"></div>
</section>

<section id="travel" class="home-section">
  <div class="title-block">
    <div class="kicker">Field notes</div>
    <h2>Hawaii 2025</h2>
    <div class="title-rule"></div>
  </div>
  <img class="feature-photo" src="/assets/falls.jpg" alt="Ho'opi'i Falls swimming hole">
  <div class="date-list">
    {% assign trip_posts = site.posts | reverse %}
    {% for post in trip_posts %}
      <a href="{{ post.url }}"><span class="date">{{ post.date | date: "%b %-d" }}</span><span class="date-list-title">{{ post.title }}</span></a>
    {% endfor %}
  </div>
</section>

<section id="recipes" class="home-section">
  <div class="title-block">
    <div class="kicker">Kitchen</div>
    <h2>Recipes</h2>
    <div class="title-rule"></div>
  </div>
  <div class="recipe-index">
    {% assign recipes_by_category = site.recipes | group_by: 'category' | sort: 'name' %}
    {% for category_group in recipes_by_category %}
      <div class="recipe-group">
        <h3>{{ category_group.name }}</h3>
        <div class="recipe-links">
          {% assign sorted_recipes = category_group.items | sort: 'title' %}
          {% for recipe in sorted_recipes %}
            <a href="{{ recipe.url }}">{{ recipe.title }}</a>
          {% endfor %}
        </div>
      </div>
    {% endfor %}
  </div>
</section>

<section id="projects" class="home-section">
  <div class="title-block">
    <div class="kicker">Side project</div>
    <h2>Buying vs renting calculator</h2>
    <div class="title-rule"></div>
  </div>
  <div class="card">
    <p>Compare the long-run cost of buying a home against renting and investing the difference.</p>
    <a class="button" href="/buying-vs-renting-calculator.html">Open the calculator</a>
  </div>
</section>

<section id="more" class="home-section">
  <div class="title-block">
    <div class="kicker">Commonplace</div>
    <h2>Family and quotes</h2>
    <div class="title-rule"></div>
  </div>
  <div class="link-list">
    {% for item in site.family %}
      <a href="{{ item.url }}">{{ item.title }}</a>
    {% endfor %}
    {% for quote in site.quotes %}
      <a href="{{ quote.url }}">{{ quote.title }} <span class="link-list-meta">Quote</span></a>
    {% endfor %}
  </div>
</section>
