// Common foods, per listed serving, rounded from standard USDA-style reference values.
// name | serving | grams | kcal | protein | carbs | fat
const RAW = `
Egg, large|1 egg|50|72|6.3|0.4|4.8
Egg whites|3 whites|99|51|10.8|0.7|0.2
Bacon, cooked|2 slices|16|87|5.9|0.2|6.7
Breakfast sausage|2 links|46|149|8.5|0.7|12.5
Chicken breast, cooked|1 medium breast|140|231|43|0|5
Chicken thigh, cooked, no skin|1 thigh|110|197|27|0|9
Chicken thigh, cooked, with skin|1 thigh|130|300|31|0|19
Rotisserie chicken, mixed|1 cup|140|290|36|0|15.5
Chicken wings, plain|6 wings|180|520|49|0|35
Chicken tenders, breaded|3 pieces|130|350|24|21|19
Ground beef 80/20, cooked|4 oz|113|290|28|0|19.5
Ground beef 90/10, cooked|4 oz|113|230|29|0|12
Ground turkey, cooked|4 oz|113|230|31|0|11.7
Steak, sirloin, cooked|6 oz|170|360|49|0|17
Steak, ribeye, cooked|6 oz|170|460|42|0|32
Steak, ribeye, raw weight|8 oz|227|622|42.5|0|49.5
Steak, sirloin, raw weight|8 oz|227|456|46|0|28.8
Steak, New York strip, cooked|6 oz|170|400|46|0|23
Steak, filet mignon, cooked|6 oz|170|380|46|0|21
Ground beef 80/20, raw weight|4 oz|113|287|19.4|0|22.6
Chicken breast, raw weight|4 oz|113|136|25.4|0|2.9
Pork chop, cooked|1 chop|140|300|37|0|16
Pulled pork, no sauce|1 cup|140|330|37|0|20
Ham, sliced|3 slices|84|100|14|3|3.5
Turkey breast, deli|3 slices|84|85|15|3|1.2
Salmon, cooked|6 oz|170|350|38|0|21
Tuna, canned in water|1 can, drained|120|125|27|0|1
Shrimp, cooked|4 oz|113|112|27|0.2|0.3
Tilapia, cooked|1 fillet|110|140|29|0|3
Tofu, firm|1/2 block|170|245|27|5|15
Protein powder, whey|1 scoop|31|120|24|3|1.5
Protein bar|1 bar|60|210|20|22|8
Protein shake, ready to drink|1 bottle|325|160|30|5|3
Milk, whole|1 cup|244|149|7.7|11.7|7.9
Milk, 2%|1 cup|244|122|8|12|4.8
Milk, skim|1 cup|245|83|8.3|12.2|0.2
Chocolate milk, whole|1 cup|250|208|7.9|26|8.5
Oat milk|1 cup|240|120|3|16|5
Almond milk, unsweetened|1 cup|240|35|1|1.5|2.7
Greek yogurt, plain, nonfat|3/4 cup|170|100|17.5|6.1|0.7
Greek yogurt, plain, whole|3/4 cup|170|165|15.3|6.8|8.5
Cottage cheese, 4%|1 cup|210|206|23.3|7.1|9
Cheddar cheese|1 slice|28|113|6.6|0.6|9.3
Mozzarella, shredded|1/4 cup|28|85|6.3|0.6|6.3
Parmesan, grated|2 tbsp|10|42|2.9|1.4|2.8
Cream cheese|2 tbsp|29|101|1.7|1.6|10
Rice, white, cooked|1 cup|158|205|4.3|44.5|0.4
Rice, brown, cooked|1 cup|195|218|4.5|46|1.6
Pasta, cooked|1 cup|140|220|8.1|43|1.3
Quinoa, cooked|1 cup|185|222|8.1|39.4|3.6
Oatmeal, dry oats|1/2 cup|40|150|5|27|3
Granola|1/2 cup|60|290|7|38|12.5
Cereal, sweetened|1 cup|36|140|2|31|1.5
Bread, white|1 slice|28|75|2.5|14|1
Bread, whole wheat|1 slice|32|81|4|13.8|1.1
Bagel, plain|1 bagel|105|277|11|55|1.4
English muffin|1 muffin|57|132|5|26|1
Tortilla, flour, 10 inch|1 tortilla|70|215|5.8|36|5.3
Tortilla, corn|2 small|52|113|3|23|1.5
Hamburger bun|1 bun|50|140|4.8|25|2.1
Pancakes|3 medium|115|260|7.4|33|11
Waffle, frozen|2 waffles|70|195|4.5|31|6
Croissant|1 medium|57|231|4.7|26|12
Muffin, blueberry|1 large|115|430|6|60|19
Potato, baked|1 medium|173|161|4.3|36.6|0.2
Sweet potato, baked|1 medium|130|117|2.6|27|0.2
Mashed potatoes|1 cup|210|237|4|35|9
French fries|medium order|117|365|4|48|17
Hash browns|1 cup|156|413|4.7|55|19.5
Black beans, cooked|1/2 cup|86|114|7.6|20|0.5
Refried beans|1/2 cup|120|110|6.5|18|1.5
Chickpeas, cooked|1/2 cup|82|134|7.3|22.5|2.1
Lentils, cooked|1/2 cup|99|115|9|20|0.4
Hummus|2 tbsp|30|71|2.4|4.5|5.3
Banana|1 medium|118|105|1.3|27|0.4
Apple|1 medium|182|95|0.5|25|0.3
Orange|1 medium|131|62|1.2|15.4|0.2
Strawberries|1 cup|152|49|1|11.7|0.5
Blueberries|1 cup|148|84|1.1|21.4|0.5
Grapes|1 cup|151|104|1.1|27|0.2
Raisins|1/4 cup|40|120|1.2|32|0.2
Dates, medjool|2 dates|48|133|0.9|36|0.1
Avocado|1/2 avocado|100|160|2|8.5|14.7
Broccoli, cooked|1 cup|156|55|3.7|11|0.6
Green beans, cooked|1 cup|125|44|2.4|9.9|0.4
Salad greens|2 cups|85|15|1.2|2.5|0.2
Mixed vegetables, cooked|1 cup|160|100|4.5|20|0.3
Corn|1/2 cup|82|79|2.8|17|1.2
Peanut butter|2 tbsp|32|190|7.1|7.1|16
Almond butter|2 tbsp|32|196|6.7|6|17.8
Almonds|1 handful|28|164|6|6.1|14.2
Peanuts|1 handful|28|166|6.9|6|14.1
Cashews|1 handful|28|157|5.2|8.6|12.4
Trail mix|1/4 cup|38|175|5.2|17|11
Olive oil|1 tbsp|13.5|119|0|0|13.5
Butter|1 tbsp|14|102|0.1|0|11.5
Mayonnaise|1 tbsp|14|94|0.1|0.1|10.3
Ranch dressing|2 tbsp|30|129|0.4|1.8|13.4
Ketchup|1 tbsp|17|17|0.2|4.7|0
BBQ sauce|2 tbsp|36|62|0.3|15|0.2
Honey|1 tbsp|21|64|0.1|17|0
Maple syrup|2 tbsp|40|104|0|27|0
Sugar|1 tsp|4|16|0|4.2|0
Jam|1 tbsp|20|56|0.1|14|0
Sour cream|2 tbsp|24|47|0.6|1.1|4.6
Guacamole|1/4 cup|60|95|1.2|5|8.5
Salsa|1/4 cup|64|18|1|4|0.1
Marinara sauce|1/2 cup|125|65|1.8|10|2
Alfredo sauce|1/4 cup|62|110|2|3|10
Pizza, cheese|1 slice|107|285|12|36|10.4
Pizza, pepperoni|1 slice|111|313|13|35.5|13.2
Cheeseburger, single|1 burger|150|400|22|32|20
Hot dog with bun|1 hot dog|100|300|11|24|18
Burrito, chicken and rice|1 large|450|850|48|100|28
Quesadilla, chicken|1 quesadilla|180|530|30|40|28
Tacos, beef|2 tacos|200|430|20|34|24
Mac and cheese|1 cup|200|380|14|47|15
Lasagna with meat|1 piece|250|375|24|32|17
Spaghetti with meat sauce|2 cups|500|650|32|85|20
Fried rice|1 cup|165|290|9|42|9.5
Ramen, instant|1 pack|85|375|8|53|14
Pad thai|1 plate|350|650|27|85|22
Orange chicken|1 serving|160|490|25|51|21
Sushi roll, California|8 pieces|200|270|8|42|7.5
Chili with beans|1 cup|250|290|18|29|11.5
Caesar salad with chicken|1 bowl|300|470|35|15|30
Grilled cheese|1 sandwich|120|375|14|29|22.5
PB&J sandwich|1 sandwich|110|380|13|49|16
Potato chips|1 small bag|28|152|2|15|10
Tortilla chips|1 handful|28|140|2|19|6.6
Popcorn, buttered|3 cups|33|170|2.5|17|10.5
Pretzels|1 handful|28|108|2.9|22.5|0.7
Crackers|6 crackers|18|85|1.5|11|4
Granola bar|1 bar|42|190|3|29|7
Chocolate bar|1 bar|43|230|3.3|25.5|13
Dark chocolate|3 squares|30|170|2.3|14|12.5
Ice cream|1 cup|132|275|4.6|31|14.5
Cookie, chocolate chip|1 large|50|245|2.7|32|12
Brownie|1 square|60|250|3|36|11
Donut, glazed|1 donut|64|265|4|31|14.5
Orange juice|1 cup|248|112|1.7|26|0.5
Apple juice|1 cup|248|114|0.2|28|0.3
Cola|1 can|368|150|0|39|0
Sports drink|1 bottle|591|140|0|36|0
Coffee, black|1 cup|240|2|0.3|0|0
Latte, whole milk|16 oz|480|225|12|18|11.5
Beer, regular|1 can|356|153|1.6|12.6|0
Beer, light|1 can|354|103|0.9|5.8|0
Wine|5 oz|147|123|0.1|3.8|0
Mass gainer shake|1 serving|165|640|32|115|5.5
Homemade shake: milk, whey, banana, peanut butter|1 shake|440|564|40|49|26
`;
export const BUILTIN = RAW.trim().split('\n').map((line, i) => {
  const [name, serving, g, kcal, p, c, f] = line.split('|');
  return { id: `b${i}`, name, serving, grams: +g, kcal: +kcal, p: +p, c: +c, f: +f, source: 'Common food' };
});

// Building blocks for places that don't post nutrition. Values are a "regular"
// restaurant portion; `unsure` is how far off a typical guess is.
const part = (name, hint, kcal, p, c, f, unsure) => ({ name, hint, kcal, p, c, f, unsure });
export const PARTS = {
  protein: { label: 'Protein', items: [
    part('Grilled chicken', 'about 5 oz', 240, 41, 1, 8, 0.2),
    part('Fried chicken', 'about 6 oz, breaded', 450, 34, 20, 26, 0.25),
    part('Chopped or halal meat', 'chicken or lamb, 5 oz', 350, 30, 4, 24, 0.25),
    part('Steak or beef', 'about 5 oz', 340, 37, 0, 21, 0.25),
    part('Burger patty', 'about 5 oz cooked', 370, 33, 0, 26, 0.2),
    part('Pork', 'about 5 oz', 350, 34, 2, 23, 0.25),
    part('Bacon or sausage', '3 slices or 2 links', 180, 11, 1, 15, 0.25),
    part('Salmon', 'about 6 oz', 370, 37, 0, 24, 0.2),
    part('White fish', 'about 6 oz, grilled', 220, 37, 0, 7, 0.2),
    part('Shrimp', 'about 5 oz', 180, 31, 2, 5, 0.25),
    part('Deli meat', 'about 4 oz', 160, 22, 4, 6, 0.2),
    part('Eggs', '2 eggs, cooked in butter', 200, 13, 1, 16, 0.15),
    part('Tofu', 'about 5 oz, pan-fried', 250, 19, 8, 16, 0.25),
    part('Beans or lentils', 'about 1 cup', 230, 15, 40, 1, 0.2),
  ] },
  carb: { label: 'Carbs', items: [
    part('Rice', 'about 1.5 cups', 320, 6, 67, 2, 0.2),
    part('Fried or seasoned rice', 'about 1.5 cups', 430, 10, 63, 14, 0.25),
    part('Pasta', 'about 2 cups', 440, 16, 86, 3, 0.2),
    part('Noodles', 'about 2 cups', 420, 13, 74, 8, 0.25),
    part('Bun or roll', '1 bun', 200, 6, 34, 4, 0.15),
    part('Sandwich bread or sub', '6-8 inch or 2 thick slices', 280, 10, 52, 3, 0.2),
    part('Large tortilla or wrap', '12 inch', 300, 8, 50, 8, 0.15),
    part('Small tortillas', '3 small', 180, 4, 34, 3, 0.2),
    part('Pita or naan', '1 piece', 270, 9, 47, 5, 0.2),
    part('Fries', '1 side', 400, 5, 51, 20, 0.25),
    part('Potatoes', 'about 1.5 cups', 270, 5, 45, 8, 0.25),
    part('Pizza crust', '2 slices worth', 330, 11, 62, 4, 0.2),
    part('Pancakes or waffle', '3 pancakes or 1 waffle', 450, 11, 63, 17, 0.25),
  ] },
  extra: { label: 'Sauce, cheese and sides', items: [
    part('Cooking oil or butter', 'most restaurant food', 120, 0, 0, 13.5, 0.5),
    part('Creamy sauce or mayo', 'about 3 tbsp', 200, 1, 3, 21, 0.4),
    part('Sweet sauce or glaze', 'about 3 tbsp', 110, 1, 26, 0, 0.4),
    part('Tomato or light sauce', 'about 1/2 cup', 70, 2, 10, 3, 0.35),
    part('Curry or gravy', 'about 3/4 cup', 240, 4, 14, 19, 0.4),
    part('Cheese', 'about 1.5 oz', 160, 10, 1, 13, 0.25),
    part('Avocado or guacamole', 'about 1/3 cup', 130, 2, 7, 11.5, 0.25),
    part('Salad dressing', 'about 3 tbsp', 190, 1, 6, 18, 0.4),
    part('Vegetables or salad', '1 side', 50, 2, 9, 1, 0.4),
    part('Soup', '1 bowl', 200, 10, 22, 8, 0.4),
    part('Dessert', '1 regular slice or cookie', 380, 4, 50, 18, 0.35),
    part('Soda or sweet drink', 'about 20 oz', 240, 0, 61, 0, 0.2),
    part('Milkshake', 'about 16 oz', 650, 14, 85, 29, 0.25),
  ] },
};
export const SIZES = [
  { id: 's', label: 'Small', k: 0.65 },
  { id: 'm', label: 'Regular', k: 1 },
  { id: 'l', label: 'Large', k: 1.4 },
  { id: 'xl', label: 'Double', k: 2 },
];
