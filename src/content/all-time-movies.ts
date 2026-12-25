/**
 * All-time movie pool for the GOAT Draft game and the All-Time Greats list.
 *
 * Numbers are APPROXIMATE and hand-entered (fix as we go):
 *  - adj = US domestic gross adjusted to today's dollars, in $M
 *  - rt  = Rotten Tomatoes critics %, imdb = IMDb rating, wins = Oscar wins, bp = won Best Picture
 * Posters come from TMDB at render time (services/all-time.service.ts).
 *
 * Row format: title|year|genres|studio|director|lead|adj|rt|imdb|wins|bp[|colead]
 * genres: action, comedy, drama, horror (incl. thriller), scifi (incl. fantasy), family (animated & family)
 */

export type GoatGenre = "action" | "comedy" | "drama" | "horror" | "scifi" | "family";

export interface AllTimeMovie {
  id: string;
  title: string;
  year: number;
  genres: GoatGenre[];
  studio: string;
  director: string;
  lead: string;
  /** Second-billed star, when they share the movie (counts at 60% in the people lists). */
  colead?: string;
  adj: number;
  rt: number;
  imdb: number;
  wins: number;
  bp: boolean;
}

export const GENRE_LABEL: Record<GoatGenre, string> = {
  action: "Action",
  comedy: "Comedy",
  drama: "Drama",
  horror: "Horror / Thriller",
  scifi: "Sci-Fi / Fantasy",
  family: "Animated / Family",
};

const ROWS = `
The Dark Knight|2008|action,drama|Warner Bros.|Christopher Nolan|Christian Bale|870|94|9.0|2|0
Avengers: Endgame|2019|action,scifi|Disney|Russo Brothers|Robert Downey Jr.|1100|94|8.4|0|0
The Avengers|2012|action,scifi|Disney|Joss Whedon|Robert Downey Jr.|920|91|8.0|0|0
Avengers: Infinity War|2018|action,scifi|Disney|Russo Brothers|Robert Downey Jr.|880|85|8.4|0|0
Black Panther|2018|action,scifi|Disney|Ryan Coogler|Chadwick Boseman|900|96|7.3|3|0
Top Gun: Maverick|2022|action,drama|Paramount|Joseph Kosinski|Tom Cruise|800|96|8.2|1|0
Top Gun|1986|action,drama|Paramount|Tony Scott|Tom Cruise|500|58|6.9|1|0
Mad Max: Fury Road|2015|action,scifi|Warner Bros.|George Miller|Tom Hardy|200|97|8.1|6|0
Die Hard|1988|action|20th Century Fox|John McTiernan|Bruce Willis|220|94|8.2|0|0
Gladiator|2000|action,drama|DreamWorks|Ridley Scott|Russell Crowe|360|80|8.5|5|1
Raiders of the Lost Ark|1981|action|Paramount|Steven Spielberg|Harrison Ford|900|93|8.4|4|0
Terminator 2: Judgment Day|1991|action,scifi|TriStar|James Cameron|Arnold Schwarzenegger|440|91|8.6|4|0
The Matrix|1999|action,scifi|Warner Bros.|The Wachowskis|Keanu Reeves|330|83|8.7|4|0
John Wick|2014|action|Lionsgate|Chad Stahelski|Keanu Reeves|60|86|7.4|0|0
Speed|1994|action|20th Century Fox|Jan de Bont|Keanu Reeves|260|95|7.3|2|0
Mission: Impossible – Fallout|2018|action|Paramount|Christopher McQuarrie|Tom Cruise|300|98|7.7|0|0
Spider-Man: No Way Home|2021|action,scifi|Sony|Jon Watts|Tom Holland|950|93|8.2|0|0
Spider-Man|2002|action,scifi|Sony|Sam Raimi|Tobey Maguire|780|90|7.4|0|0
Iron Man|2008|action,scifi|Paramount|Jon Favreau|Robert Downey Jr.|530|94|7.9|0|0
Lethal Weapon|1987|action,comedy|Warner Bros.|Richard Donner|Mel Gibson|180|82|7.6|0|0
Batman|1989|action|Warner Bros.|Tim Burton|Michael Keaton|600|77|7.5|1|0
Kill Bill: Vol. 1|2003|action|Miramax|Quentin Tarantino|Uma Thurman|120|85|8.2|0|0
Braveheart|1995|action,drama|Paramount|Mel Gibson|Mel Gibson|170|76|8.3|5|1
Furious 7|2015|action|Universal|James Wan|Vin Diesel|450|81|7.1|0|0
The Fast and the Furious|2001|action|Universal|Rob Cohen|Vin Diesel|300|54|6.8|0|0
Casino Royale|2006|action|Sony|Martin Campbell|Daniel Craig|290|94|8.0|0|0
Skyfall|2012|action|Sony|Sam Mendes|Daniel Craig|390|92|7.8|2|0
Goldfinger|1964|action|United Artists|Guy Hamilton|Sean Connery|460|99|7.7|1|0
Wonder Woman|2017|action,scifi|Warner Bros.|Patty Jenkins|Gal Gadot|510|93|7.3|0|0
Deadpool & Wolverine|2024|action,comedy|Disney|Shawn Levy|Ryan Reynolds|660|78|7.6|0|0
Saving Private Ryan|1998|drama,action|DreamWorks|Steven Spielberg|Tom Hanks|420|94|8.6|5|0
Home Alone|1990|comedy,family|20th Century Fox|Chris Columbus|Macaulay Culkin|620|66|7.7|0|0
Ghostbusters|1984|comedy,scifi|Columbia|Ivan Reitman|Bill Murray|650|95|7.8|0|0
Beverly Hills Cop|1984|comedy,action|Paramount|Martin Brest|Eddie Murphy|670|83|7.4|0|0
Back to the Future|1985|comedy,scifi|Universal|Robert Zemeckis|Michael J. Fox|560|93|8.5|1|0
The Hangover|2009|comedy|Warner Bros.|Todd Phillips|Bradley Cooper|420|79|7.7|0|0
Meet the Parents|2000|comedy|Universal|Jay Roach|Ben Stiller|300|84|7.0|0|0
Mrs. Doubtfire|1993|comedy,family|20th Century Fox|Chris Columbus|Robin Williams|490|72|7.1|1|0
Groundhog Day|1993|comedy|Columbia|Harold Ramis|Bill Murray|170|94|8.0|0|0
Superbad|2007|comedy|Columbia|Greg Mottola|Jonah Hill|190|88|7.6|0|0
Bridesmaids|2011|comedy|Universal|Paul Feig|Kristen Wiig|230|90|6.8|0|0
Elf|2003|comedy,family|New Line|Jon Favreau|Will Ferrell|270|85|7.1|0|0
Anchorman|2004|comedy|DreamWorks|Adam McKay|Will Ferrell|150|66|7.1|0|0
Wedding Crashers|2005|comedy|New Line|David Dobkin|Owen Wilson|340|75|7.0|0|0
Tootsie|1982|comedy|Columbia|Sydney Pollack|Dustin Hoffman|540|87|7.4|1|0
Some Like It Hot|1959|comedy|United Artists|Billy Wilder|Marilyn Monroe|250|94|8.2|1|0
Animal House|1978|comedy|Universal|John Landis|John Belushi|560|91|7.4|0|0
Ferris Bueller's Day Off|1986|comedy|Paramount|John Hughes|Matthew Broderick|190|80|7.8|0|0
Dumb and Dumber|1994|comedy|New Line|Peter Farrelly|Jim Carrey|240|68|7.3|0|0
Liar Liar|1997|comedy|Universal|Tom Shadyac|Jim Carrey|340|83|6.9|0|0
There's Something About Mary|1998|comedy|20th Century Fox|Farrelly Brothers|Cameron Diaz|340|83|7.1|0|0
Barbie|2023|comedy|Warner Bros.|Greta Gerwig|Margot Robbie|670|88|6.8|1|0
Rush Hour|1998|comedy,action|New Line|Brett Ratner|Jackie Chan|250|61|7.0|0|0
Knives Out|2019|comedy,horror|Lionsgate|Rian Johnson|Daniel Craig|210|97|7.9|0|0
Men in Black|1997|comedy,scifi|Columbia|Barry Sonnenfeld|Will Smith|520|92|7.3|1|0
Titanic|1997|drama|Paramount|James Cameron|Leonardo DiCaprio|1350|88|7.9|11|1
Forrest Gump|1994|drama,comedy|Paramount|Robert Zemeckis|Tom Hanks|780|76|8.8|6|1
The Godfather|1972|drama|Paramount|Francis Ford Coppola|Marlon Brando|720|97|9.2|3|1
The Godfather Part II|1974|drama|Paramount|Francis Ford Coppola|Al Pacino|260|96|9.0|6|1
Gone with the Wind|1939|drama|MGM|Victor Fleming|Clark Gable|1900|90|8.2|8|1
The Sound of Music|1965|drama,family|20th Century Fox|Robert Wise|Julie Andrews|1400|83|8.1|5|1
Schindler's List|1993|drama|Universal|Steven Spielberg|Liam Neeson|220|98|9.0|7|1
The Shawshank Redemption|1994|drama|Columbia|Frank Darabont|Tim Robbins|60|91|9.3|0|0
Rocky|1976|drama|United Artists|John G. Avildsen|Sylvester Stallone|590|93|8.1|3|1
Good Will Hunting|1997|drama|Miramax|Gus Van Sant|Matt Damon|300|97|8.3|2|0
Pulp Fiction|1994|drama|Miramax|Quentin Tarantino|John Travolta|230|92|8.9|1|0
Goodfellas|1990|drama|Warner Bros.|Martin Scorsese|Robert De Niro|120|94|8.7|1|0
The Departed|2006|drama|Warner Bros.|Martin Scorsese|Leonardo DiCaprio|210|91|8.5|4|1
The Wolf of Wall Street|2013|drama,comedy|Paramount|Martin Scorsese|Leonardo DiCaprio|160|80|8.2|0|0
Oppenheimer|2023|drama|Universal|Christopher Nolan|Cillian Murphy|360|93|8.3|7|1
Rain Man|1988|drama|United Artists|Barry Levinson|Dustin Hoffman|400|89|8.0|4|1
One Flew Over the Cuckoo's Nest|1975|drama|United Artists|Miloš Forman|Jack Nicholson|560|94|8.7|5|1
Casablanca|1942|drama|Warner Bros.|Michael Curtiz|Humphrey Bogart|90|99|8.5|3|1
Ben-Hur|1959|drama,action|MGM|William Wyler|Charlton Heston|900|86|8.1|11|1
The Ten Commandments|1956|drama|Paramount|Cecil B. DeMille|Charlton Heston|1300|90|7.9|1|0
Doctor Zhivago|1965|drama|MGM|David Lean|Omar Sharif|1200|83|7.9|5|0
Lawrence of Arabia|1962|drama,action|Columbia|David Lean|Peter O'Toole|400|93|8.3|7|1
The Sting|1973|drama,comedy|Universal|George Roy Hill|Paul Newman|900|94|8.3|7|1
Butch Cassidy and the Sundance Kid|1969|drama,action|20th Century Fox|George Roy Hill|Paul Newman|700|89|8.0|4|0
American Sniper|2014|drama,action|Warner Bros.|Clint Eastwood|Bradley Cooper|480|72|7.3|1|0
The Blind Side|2009|drama|Warner Bros.|John Lee Hancock|Sandra Bullock|380|66|7.6|1|0
A Star Is Born|2018|drama|Warner Bros.|Bradley Cooper|Lady Gaga|290|90|7.6|1|0
Bohemian Rhapsody|2018|drama|20th Century Fox|Bryan Singer|Rami Malek|300|60|7.9|4|0
Joker|2019|drama,horror|Warner Bros.|Todd Phillips|Joaquin Phoenix|440|69|8.4|2|0
Jerry Maguire|1996|drama,comedy|TriStar|Cameron Crowe|Tom Cruise|340|85|7.3|1|0
Dances with Wolves|1990|drama|Orion|Kevin Costner|Kevin Costner|400|87|8.0|7|1
Platoon|1986|drama,action|Orion|Oliver Stone|Charlie Sheen|370|88|8.1|4|1
Jaws|1975|horror|Universal|Steven Spielberg|Roy Scheider|1250|97|8.1|3|0
The Exorcist|1973|horror|Warner Bros.|William Friedkin|Ellen Burstyn|1050|78|8.1|2|0
The Silence of the Lambs|1991|horror,drama|Orion|Jonathan Demme|Jodie Foster|300|95|8.6|5|1
Psycho|1960|horror|Paramount|Alfred Hitchcock|Anthony Perkins|320|97|8.5|0|0
The Sixth Sense|1999|horror,drama|Disney|M. Night Shyamalan|Bruce Willis|570|86|8.2|0|0
It|2017|horror|Warner Bros.|Andy Muschietti|Bill Skarsgård|410|86|7.3|0|0
Get Out|2017|horror|Universal|Jordan Peele|Daniel Kaluuya|220|98|7.8|1|0
A Quiet Place|2018|horror,scifi|Paramount|John Krasinski|Emily Blunt|240|96|7.5|0|0
Halloween|1978|horror|Compass|John Carpenter|Jamie Lee Curtis|230|96|7.7|0|0
The Shining|1980|horror|Warner Bros.|Stanley Kubrick|Jack Nicholson|150|83|8.4|0|0
Scream|1996|horror|Dimension|Wes Craven|Neve Campbell|230|80|7.4|0|0
The Conjuring|2013|horror|Warner Bros.|James Wan|Vera Farmiga|190|86|7.5|0|0
The Blair Witch Project|1999|horror|Artisan|Daniel Myrick|Heather Donahue|290|86|6.5|0|0
Paranormal Activity|2009|horror|Paramount|Oren Peli|Katie Featherston|150|83|6.3|0|0
Se7en|1995|horror,drama|New Line|David Fincher|Brad Pitt|210|83|8.6|0|0
Fatal Attraction|1987|horror,drama|Paramount|Adrian Lyne|Michael Douglas|430|78|6.9|0|0
Gremlins|1984|horror,comedy|Warner Bros.|Joe Dante|Zach Galligan|390|86|7.3|0|0
The Ring|2002|horror|DreamWorks|Gore Verbinski|Naomi Watts|200|71|7.1|0|0
Poltergeist|1982|horror|MGM|Tobe Hooper|JoBeth Williams|240|86|7.3|0|0
Sinners|2025|horror,drama|Warner Bros.|Ryan Coogler|Michael B. Jordan|280|97|7.7|0|0
Alien|1979|scifi,horror|20th Century Fox|Ridley Scott|Sigourney Weaver|330|93|8.5|1|0
Star Wars|1977|scifi,action|20th Century Fox|George Lucas|Mark Hamill|1700|93|8.6|6|0
The Empire Strikes Back|1980|scifi,action|20th Century Fox|Irvin Kershner|Mark Hamill|900|95|8.7|1|0
Return of the Jedi|1983|scifi,action|20th Century Fox|Richard Marquand|Mark Hamill|850|83|8.3|0|0
Star Wars: The Force Awakens|2015|scifi,action|Disney|J.J. Abrams|Daisy Ridley|1250|93|7.8|0|0
E.T. the Extra-Terrestrial|1982|scifi,family|Universal|Steven Spielberg|Henry Thomas|1350|99|7.9|4|0
Jurassic Park|1993|scifi,action|Universal|Steven Spielberg|Sam Neill|870|91|8.2|3|0
Jurassic World|2015|scifi,action|Universal|Colin Trevorrow|Chris Pratt|900|71|6.9|0|0
Avatar|2009|scifi,action|20th Century Fox|James Cameron|Sam Worthington|1100|81|7.9|3|0
Avatar: The Way of Water|2022|scifi,action|20th Century Studios|James Cameron|Sam Worthington|720|76|7.5|1|0
Inception|2010|scifi,action|Warner Bros.|Christopher Nolan|Leonardo DiCaprio|420|87|8.8|4|0
Interstellar|2014|scifi,drama|Paramount|Christopher Nolan|Matthew McConaughey|240|73|8.7|1|0
The Lord of the Rings: The Return of the King|2003|scifi,action|New Line|Peter Jackson|Elijah Wood|630|94|9.0|11|1
The Lord of the Rings: The Fellowship of the Ring|2001|scifi,action|New Line|Peter Jackson|Elijah Wood|530|91|8.9|4|0
Harry Potter and the Sorcerer's Stone|2001|scifi,family|Warner Bros.|Chris Columbus|Daniel Radcliffe|580|81|7.7|0|0
Harry Potter and the Deathly Hallows – Part 2|2011|scifi,action|Warner Bros.|David Yates|Daniel Radcliffe|510|96|8.1|0|0
Close Encounters of the Third Kind|1977|scifi|Columbia|Steven Spielberg|Richard Dreyfuss|560|95|7.6|1|0
2001: A Space Odyssey|1968|scifi|MGM|Stanley Kubrick|Keir Dullea|380|92|8.3|1|0
The Wizard of Oz|1939|scifi,family|MGM|Victor Fleming|Judy Garland|200|98|8.1|2|0
Dune: Part Two|2024|scifi,action|Warner Bros.|Denis Villeneuve|Timothée Chalamet|300|92|8.5|2|0
Gravity|2013|scifi,drama|Warner Bros.|Alfonso Cuarón|Sandra Bullock|370|96|7.7|7|0
Independence Day|1996|scifi,action|20th Century Fox|Roland Emmerich|Will Smith|660|68|7.0|1|0
Pirates of the Caribbean: The Curse of the Black Pearl|2003|scifi,action|Disney|Gore Verbinski|Johnny Depp|520|80|8.1|0|0
Pirates of the Caribbean: Dead Man's Chest|2006|scifi,action|Disney|Gore Verbinski|Johnny Depp|660|53|7.4|1|0
Guardians of the Galaxy|2014|scifi,comedy|Disney|James Gunn|Chris Pratt|440|92|8.0|0|0
Wicked|2024|scifi,drama|Universal|Jon M. Chu|Cynthia Erivo|490|88|7.4|2|0
The Hunger Games|2012|scifi,action|Lionsgate|Gary Ross|Jennifer Lawrence|560|84|7.2|0|0
The Hunger Games: Catching Fire|2013|scifi,action|Lionsgate|Francis Lawrence|Jennifer Lawrence|580|90|7.5|0|0
Snow White and the Seven Dwarfs|1937|family|Disney|David Hand|Adriana Caselotti|1100|98|7.6|0|0
Mary Poppins|1964|family,comedy|Disney|Robert Stevenson|Julie Andrews|900|96|7.8|5|0
The Lion King|1994|family|Disney|Roger Allers|Matthew Broderick|810|93|8.5|2|0
The Lion King (2019)|2019|family|Disney|Jon Favreau|Donald Glover|700|52|6.8|0|0
Toy Story|1995|family,comedy|Pixar|John Lasseter|Tom Hanks|420|100|8.3|0|0
Toy Story 3|2010|family|Pixar|Lee Unkrich|Tom Hanks|530|98|8.3|2|0
Finding Nemo|2003|family,comedy|Pixar|Andrew Stanton|Albert Brooks|580|99|8.2|1|0
The Incredibles|2004|family,action|Pixar|Brad Bird|Craig T. Nelson|450|97|8.0|2|0
Incredibles 2|2018|family,action|Pixar|Brad Bird|Craig T. Nelson|720|93|7.5|0|0
Inside Out|2015|family,comedy|Pixar|Pete Docter|Amy Poehler|440|98|8.1|1|0
Inside Out 2|2024|family,comedy|Pixar|Kelsey Mann|Amy Poehler|680|91|7.5|0|0
Up|2009|family|Pixar|Pete Docter|Ed Asner|420|98|8.3|2|0
Coco|2017|family|Pixar|Lee Unkrich|Anthony Gonzalez|280|97|8.4|2|0
Frozen|2013|family|Disney|Chris Buck & Jennifer Lee|Kristen Bell|560|90|7.4|2|0
Frozen II|2019|family|Disney|Chris Buck & Jennifer Lee|Kristen Bell|540|77|6.8|0|0
Zootopia|2016|family,comedy|Disney|Byron Howard|Ginnifer Goodwin|440|98|8.0|1|0
Moana|2016|family|Disney|Ron Clements|Auliʻi Cravalho|320|95|7.6|0|0
Aladdin|1992|family,comedy|Disney|Ron Clements|Robin Williams|450|95|8.0|2|0
Beauty and the Beast|1991|family|Disney|Gary Trousdale|Paige O'Hara|420|95|8.0|2|0
Bambi|1942|family|Disney|David Hand|Bobby Stewart|700|90|7.3|0|0
One Hundred and One Dalmatians|1961|family|Disney|Clyde Geronimi|Rod Taylor|1000|98|7.3|0|0
The Jungle Book|1967|family|Disney|Wolfgang Reitherman|Phil Harris|800|88|7.6|0|0
Shrek|2001|family,comedy|DreamWorks|Andrew Adamson|Mike Myers|450|88|7.9|1|0
Shrek 2|2004|family,comedy|DreamWorks|Andrew Adamson|Mike Myers|770|89|7.3|0|0
Despicable Me 2|2013|family,comedy|Universal|Pierre Coffin|Steve Carell|490|75|7.3|0|0
The Super Mario Bros. Movie|2023|family,comedy|Universal|Aaron Horvath|Chris Pratt|620|59|7.0|0|0
Spider-Man: Into the Spider-Verse|2018|family,action|Sony|Bob Persichetti|Shameik Moore|240|97|8.4|1|0
Lilo & Stitch|2025|family,comedy|Disney|Dean Fleischer Camp|Maia Kealoha|430|70|7.0|0|0
Inglourious Basterds|2009|action,drama|The Weinstein Company|Quentin Tarantino|Brad Pitt|170|89|8.4|1|0|Mélanie Laurent
Django Unchained|2012|action,drama|The Weinstein Company|Quentin Tarantino|Jamie Foxx|230|87|8.5|2|0|Christoph Waltz
Once Upon a Time in Hollywood|2019|drama,comedy|Sony|Quentin Tarantino|Leonardo DiCaprio|170|85|7.6|2|0|Brad Pitt
Reservoir Dogs|1992|drama|Miramax|Quentin Tarantino|Harvey Keitel|6|90|8.3|0|0
Kill Bill: Vol. 2|2004|action|Miramax|Quentin Tarantino|Uma Thurman|110|84|8.0|0|0
The Dark Knight Rises|2012|action,drama|Warner Bros.|Christopher Nolan|Christian Bale|620|87|8.4|0|0|Anne Hathaway
Batman Begins|2005|action|Warner Bros.|Christopher Nolan|Christian Bale|330|85|8.2|0|0
Dunkirk|2017|action,drama|Warner Bros.|Christopher Nolan|Fionn Whitehead|240|92|7.8|3|0
The Prestige|2006|drama,scifi|Warner Bros.|Christopher Nolan|Hugh Jackman|85|76|8.5|0|0|Christian Bale
Memento|2000|drama,horror|Newmarket|Christopher Nolan|Guy Pearce|45|94|8.4|0|0
Taxi Driver|1976|drama,horror|Columbia|Martin Scorsese|Robert De Niro|160|89|8.2|0|0|Jodie Foster
Raging Bull|1980|drama|United Artists|Martin Scorsese|Robert De Niro|70|92|8.1|2|0
Killers of the Flower Moon|2023|drama|Apple|Martin Scorsese|Leonardo DiCaprio|70|93|7.6|0|0|Lily Gladstone
A Clockwork Orange|1971|scifi,drama|Warner Bros.|Stanley Kubrick|Malcolm McDowell|170|86|8.3|0|0
Full Metal Jacket|1987|drama,action|Warner Bros.|Stanley Kubrick|Matthew Modine|110|91|8.3|0|0
Vertigo|1958|horror,drama|Paramount|Alfred Hitchcock|James Stewart|70|93|8.2|0|0|Kim Novak
Rear Window|1954|horror|Paramount|Alfred Hitchcock|James Stewart|300|98|8.5|0|0|Grace Kelly
North by Northwest|1959|action,horror|MGM|Alfred Hitchcock|Cary Grant|130|97|8.3|0|0|Eva Marie Saint
The Birds|1963|horror|Universal|Alfred Hitchcock|Tippi Hedren|100|91|7.6|0|0
Fight Club|1999|drama|20th Century Fox|David Fincher|Brad Pitt|65|81|8.8|0|0|Edward Norton
Gone Girl|2014|horror,drama|20th Century Fox|David Fincher|Ben Affleck|220|88|8.1|0|0|Rosamund Pike
The Social Network|2010|drama|Columbia|David Fincher|Jesse Eisenberg|140|96|7.8|3|0
Fargo|1996|drama,comedy|Gramercy|Coen Brothers|Frances McDormand|50|94|8.1|2|0
No Country for Old Men|2007|horror,drama|Miramax|Coen Brothers|Josh Brolin|110|93|8.2|4|1|Javier Bardem
Apocalypse Now|1979|drama,action|United Artists|Francis Ford Coppola|Martin Sheen|330|91|8.4|2|0
Blade Runner|1982|scifi|Warner Bros.|Ridley Scott|Harrison Ford|85|89|8.1|0|0
The Martian|2015|scifi,drama|20th Century Fox|Ridley Scott|Matt Damon|300|91|8.0|0|0
Thelma & Louise|1991|drama|MGM|Ridley Scott|Susan Sarandon|100|88|7.6|1|0|Geena Davis
The Terminator|1984|action,scifi|Orion|James Cameron|Arnold Schwarzenegger|110|100|8.1|0|0|Linda Hamilton
Aliens|1986|scifi,action|20th Century Fox|James Cameron|Sigourney Weaver|190|97|8.4|2|0
Catch Me If You Can|2002|drama,comedy|DreamWorks|Steven Spielberg|Leonardo DiCaprio|260|96|8.1|0|0|Tom Hanks
Little Women|2019|drama|Sony|Greta Gerwig|Saoirse Ronan|150|95|7.8|1|0|Florence Pugh
Lady Bird|2017|comedy,drama|A24|Greta Gerwig|Saoirse Ronan|65|99|7.4|0|0
The Hurt Locker|2009|drama,action|Summit|Kathryn Bigelow|Jeremy Renner|25|97|7.5|6|1
Zero Dark Thirty|2012|drama|Columbia|Kathryn Bigelow|Jessica Chastain|125|91|7.4|1|0
Point Break|1991|action|20th Century Fox|Kathryn Bigelow|Keanu Reeves|95|71|7.3|0|0|Patrick Swayze
Lost in Translation|2003|drama,comedy|Focus Features|Sofia Coppola|Bill Murray|70|95|7.7|1|0|Scarlett Johansson
Sleepless in Seattle|1993|comedy,drama|TriStar|Nora Ephron|Tom Hanks|280|75|6.8|0|0|Meg Ryan
You've Got Mail|1998|comedy|Warner Bros.|Nora Ephron|Tom Hanks|220|69|6.7|0|0|Meg Ryan
Big|1988|comedy,family|20th Century Fox|Penny Marshall|Tom Hanks|260|97|7.3|0|0
A League of Their Own|1992|comedy,drama|Columbia|Penny Marshall|Geena Davis|230|81|7.3|0|0|Tom Hanks
Clueless|1995|comedy|Paramount|Amy Heckerling|Alicia Silverstone|120|81|6.9|0|0
Fast Times at Ridgemont High|1982|comedy|Universal|Amy Heckerling|Sean Penn|85|77|7.1|0|0
Nomadland|2020|drama|Searchlight|Chloé Zhao|Frances McDormand|5|93|7.3|3|1
Promising Young Woman|2020|horror,drama|Focus Features|Emerald Fennell|Carey Mulligan|8|90|7.5|1|0
The Substance|2024|horror|Mubi|Coralie Fargeat|Demi Moore|20|89|7.3|1|0|Margaret Qualley
Past Lives|2023|drama|A24|Celine Song|Greta Lee|12|95|7.8|0|0
Selma|2014|drama|Paramount|Ava DuVernay|David Oyelowo|65|99|7.5|1|0
The Piano|1993|drama|Miramax|Jane Campion|Holly Hunter|80|90|7.5|3|0
Something's Gotta Give|2003|comedy|Columbia|Nancy Meyers|Jack Nicholson|180|71|6.7|0|0|Diane Keaton
What Women Want|2000|comedy|Paramount|Nancy Meyers|Mel Gibson|300|54|6.4|0|0|Helen Hunt
Twilight|2008|scifi,drama|Summit|Catherine Hardwicke|Kristen Stewart|300|49|5.3|0|0|Robert Pattinson
Pitch Perfect 2|2015|comedy|Universal|Elizabeth Banks|Anna Kendrick|240|65|6.4|0|0
Mamma Mia!|2008|comedy,family|Universal|Phyllida Lloyd|Meryl Streep|230|55|6.5|0|0|Amanda Seyfried
Pretty Woman|1990|comedy,drama|Touchstone|Garry Marshall|Julia Roberts|400|64|7.1|0|0|Richard Gere
Erin Brockovich|2000|drama|Universal|Steven Soderbergh|Julia Roberts|200|85|7.4|1|0
Notting Hill|1999|comedy|Universal|Roger Michell|Julia Roberts|190|83|7.2|0|0|Hugh Grant
The Devil Wears Prada|2006|comedy|20th Century Fox|David Frankel|Meryl Streep|200|75|6.9|0|0|Anne Hathaway
Kramer vs. Kramer|1979|drama|Columbia|Robert Benton|Dustin Hoffman|430|88|7.8|5|1|Meryl Streep
Breakfast at Tiffany's|1961|comedy,drama|Paramount|Blake Edwards|Audrey Hepburn|110|88|7.6|2|0
Roman Holiday|1953|comedy|Paramount|William Wyler|Audrey Hepburn|110|96|8.0|3|0|Gregory Peck
My Fair Lady|1964|drama,family|Warner Bros.|George Cukor|Audrey Hepburn|380|94|7.8|8|1|Rex Harrison
La La Land|2016|drama,comedy|Lionsgate|Damien Chazelle|Emma Stone|190|91|8.0|6|0|Ryan Gosling
Poor Things|2023|comedy,scifi|Searchlight|Yorgos Lanthimos|Emma Stone|40|92|7.8|4|0
Black Swan|2010|horror,drama|Fox Searchlight|Darren Aronofsky|Natalie Portman|150|85|8.0|1|0
Hereditary|2018|horror|A24|Ari Aster|Toni Collette|50|90|7.3|0|0
Everything Everywhere All at Once|2022|scifi,comedy|A24|Daniels|Michelle Yeoh|85|94|7.8|7|1|Ke Huy Quan
Captain Marvel|2019|action,scifi|Disney|Anna Boden & Ryan Fleck|Brie Larson|500|79|6.8|0|0
Sister Act|1992|comedy|Touchstone|Emile Ardolino|Whoopi Goldberg|300|77|6.5|0|0
Legally Blonde|2001|comedy|MGM|Robert Luketic|Reese Witherspoon|160|71|6.4|0|0
Mean Girls|2004|comedy|Paramount|Mark Waters|Lindsay Lohan|160|84|7.1|0|0|Rachel McAdams
The Bourne Ultimatum|2007|action|Universal|Paul Greengrass|Matt Damon|300|92|8.0|3|0
The Bourne Identity|2002|action|Universal|Doug Liman|Matt Damon|210|84|7.9|0|0
Edge of Tomorrow|2014|action,scifi|Warner Bros.|Doug Liman|Tom Cruise|130|91|7.9|0|0
Mission: Impossible|1996|action|Paramount|Brian De Palma|Tom Cruise|350|66|7.2|0|0
Mission: Impossible – Dead Reckoning Part One|2023|action|Paramount|Christopher McQuarrie|Tom Cruise|180|96|7.6|0|0
The Rock|1996|action|Disney|Michael Bay|Sean Connery|280|67|7.4|0|0|Nicolas Cage
Face/Off|1997|action|Paramount|John Woo|John Travolta|230|92|7.3|0|0|Nicolas Cage
Con Air|1997|action|Disney|Simon West|Nicolas Cage|210|57|6.9|0|0
Armageddon|1998|action,scifi|Disney|Michael Bay|Bruce Willis|390|43|6.7|0|0
Transformers|2007|action,scifi|Paramount|Michael Bay|Shia LaBeouf|490|57|7.0|0|0
Bad Boys|1995|action,comedy|Columbia|Michael Bay|Will Smith|130|43|6.9|0|0|Martin Lawrence
Predator|1987|action,scifi|20th Century Fox|John McTiernan|Arnold Schwarzenegger|160|80|7.8|0|0
Total Recall|1990|action,scifi|TriStar|Paul Verhoeven|Arnold Schwarzenegger|260|82|7.5|1|0
True Lies|1994|action,comedy|20th Century Fox|James Cameron|Arnold Schwarzenegger|290|71|7.3|0|0
RoboCop|1987|action,scifi|Orion|Paul Verhoeven|Peter Weller|130|93|7.6|0|0
First Blood|1982|action|Orion|Ted Kotcheff|Sylvester Stallone|130|86|7.7|0|0
Rambo: First Blood Part II|1985|action|TriStar|George P. Cosmatos|Sylvester Stallone|400|33|6.5|0|0
Rocky IV|1985|action,drama|MGM|Sylvester Stallone|Sylvester Stallone|370|38|6.9|0|0
Creed|2015|drama|MGM|Ryan Coogler|Michael B. Jordan|140|95|7.6|0|0
The Fugitive|1993|action|Warner Bros.|Andrew Davis|Harrison Ford|420|96|7.8|1|0|Tommy Lee Jones
Air Force One|1997|action|Columbia|Wolfgang Petersen|Harrison Ford|330|79|6.5|0|0
Indiana Jones and the Last Crusade|1989|action|Paramount|Steven Spielberg|Harrison Ford|440|88|8.2|1|0|Sean Connery
Indiana Jones and the Temple of Doom|1984|action|Paramount|Steven Spielberg|Harrison Ford|420|77|7.5|1|0
Crouching Tiger, Hidden Dragon|2000|action,drama|Sony|Ang Lee|Chow Yun-fat|190|98|7.9|4|0
The Mummy|1999|action,scifi|Universal|Stephen Sommers|Brendan Fraser|290|61|7.1|0|0
National Treasure|2004|action|Disney|Jon Turteltaub|Nicolas Cage|260|46|6.9|0|0
Sherlock Holmes|2009|action,comedy|Warner Bros.|Guy Ritchie|Robert Downey Jr.|300|70|7.6|0|0|Jude Law
Logan|2017|action,drama|20th Century Fox|James Mangold|Hugh Jackman|260|94|8.1|0|0
X-Men: Days of Future Past|2014|action,scifi|20th Century Fox|Bryan Singer|Hugh Jackman|280|91|7.9|0|0
Deadpool|2016|action,comedy|20th Century Fox|Tim Miller|Ryan Reynolds|440|85|8.0|0|0
Captain America: The Winter Soldier|2014|action,scifi|Disney|Russo Brothers|Chris Evans|310|90|7.7|0|0
Thor: Ragnarok|2017|action,comedy|Disney|Taika Waititi|Chris Hemsworth|370|93|7.9|0|0
Spider-Man 2|2004|action,scifi|Sony|Sam Raimi|Tobey Maguire|620|93|7.5|1|0
Superman|1978|action,scifi|Warner Bros.|Richard Donner|Christopher Reeve|560|94|7.4|0|0
The Batman|2022|action,drama|Warner Bros.|Matt Reeves|Robert Pattinson|390|85|7.8|0|0
Aquaman|2018|action,scifi|Warner Bros.|James Wan|Jason Momoa|370|65|6.8|0|0
The Incredible Hulk|2008|action,scifi|Universal|Louis Leterrier|Edward Norton|190|67|6.6|0|0
Dirty Harry|1971|action|Warner Bros.|Don Siegel|Clint Eastwood|230|91|7.7|0|0
Unforgiven|1992|drama|Warner Bros.|Clint Eastwood|Clint Eastwood|200|96|8.2|4|1
Million Dollar Baby|2004|drama|Warner Bros.|Clint Eastwood|Hilary Swank|150|90|8.1|4|1|Clint Eastwood
Gran Torino|2008|drama|Warner Bros.|Clint Eastwood|Clint Eastwood|210|81|8.1|0|0
The Good, the Bad and the Ugly|1966|action,drama|United Artists|Sergio Leone|Clint Eastwood|120|97|8.8|0|0
Heat|1995|action,drama|Warner Bros.|Michael Mann|Al Pacino|150|88|8.3|0|0|Robert De Niro
Scarface|1983|drama|Universal|Brian De Palma|Al Pacino|130|81|8.3|0|0
The Untouchables|1987|drama|Paramount|Brian De Palma|Kevin Costner|180|81|7.8|1|0|Sean Connery
Casino|1995|drama|Universal|Martin Scorsese|Robert De Niro|90|80|8.2|0|0
The Irishman|2019|drama|Netflix|Martin Scorsese|Robert De Niro|10|95|7.8|0|0
The Aviator|2004|drama|Miramax|Martin Scorsese|Leonardo DiCaprio|160|86|7.5|5|0
Shutter Island|2010|horror,drama|Paramount|Martin Scorsese|Leonardo DiCaprio|180|69|8.2|0|0
The Revenant|2015|drama|20th Century Fox|Alejandro G. Iñárritu|Leonardo DiCaprio|230|78|8.0|3|0
Birdman|2014|comedy,drama|Fox Searchlight|Alejandro G. Iñárritu|Michael Keaton|55|91|7.7|4|1
Spotlight|2015|drama|Open Road|Tom McCarthy|Mark Ruffalo|58|97|8.1|2|1
Argo|2012|drama|Warner Bros.|Ben Affleck|Ben Affleck|190|96|7.7|3|1
The King's Speech|2010|drama|The Weinstein Company|Tom Hooper|Colin Firth|190|95|8.0|4|1
Slumdog Millionaire|2008|drama|Fox Searchlight|Danny Boyle|Dev Patel|200|91|8.0|8|1
12 Years a Slave|2013|drama|Fox Searchlight|Steve McQueen|Chiwetel Ejiofor|80|95|8.1|3|1
Moonlight|2016|drama|A24|Barry Jenkins|Trevante Rhodes|35|98|7.4|3|1
Parasite|2019|drama,horror|Neon|Bong Joon Ho|Song Kang-ho|65|99|8.5|4|1
Green Book|2018|drama,comedy|Universal|Peter Farrelly|Viggo Mortensen|100|77|8.2|3|1|Mahershala Ali
The Shape of Water|2017|drama,scifi|Fox Searchlight|Guillermo del Toro|Sally Hawkins|80|92|7.3|4|1
Chicago|2002|comedy,drama|Miramax|Rob Marshall|Renée Zellweger|260|85|7.1|6|1|Catherine Zeta-Jones
A Beautiful Mind|2001|drama|Universal|Ron Howard|Russell Crowe|260|74|8.2|4|1
American Beauty|1999|drama|DreamWorks|Sam Mendes|Kevin Spacey|210|87|8.3|5|1
Shakespeare in Love|1998|comedy,drama|Miramax|John Madden|Gwyneth Paltrow|170|92|7.1|7|1
The English Patient|1996|drama|Miramax|Anthony Minghella|Ralph Fiennes|130|83|7.4|9|1
Amadeus|1984|drama|Orion|Miloš Forman|F. Murray Abraham|120|93|8.4|8|1
Terms of Endearment|1983|drama,comedy|Paramount|James L. Brooks|Shirley MacLaine|320|83|7.3|5|1|Debra Winger
Annie Hall|1977|comedy|United Artists|Woody Allen|Woody Allen|170|96|8.0|4|1|Diane Keaton
The Deer Hunter|1978|drama|Universal|Michael Cimino|Robert De Niro|190|92|8.1|5|1
West Side Story|1961|drama|United Artists|Robert Wise|Natalie Wood|330|92|7.5|10|1
The Apartment|1960|comedy,drama|United Artists|Billy Wilder|Jack Lemmon|150|93|8.3|5|1|Shirley MacLaine
On the Waterfront|1954|drama|Columbia|Elia Kazan|Marlon Brando|130|99|8.1|8|1
All About Eve|1950|drama|20th Century Fox|Joseph L. Mankiewicz|Bette Davis|90|99|8.2|6|1
It's a Wonderful Life|1946|drama|RKO|Frank Capra|James Stewart|60|94|8.6|0|0
Citizen Kane|1941|drama|RKO|Orson Welles|Orson Welles|25|99|8.3|1|0
12 Angry Men|1957|drama|United Artists|Sidney Lumet|Henry Fonda|20|100|9.0|0|0
Singin' in the Rain|1952|comedy|MGM|Gene Kelly|Gene Kelly|110|100|8.3|0|0
Dr. Strangelove|1964|comedy|Columbia|Stanley Kubrick|Peter Sellers|80|98|8.4|0|0
The Graduate|1967|comedy,drama|Embassy|Mike Nichols|Dustin Hoffman|780|86|8.0|1|0
Bonnie and Clyde|1967|drama|Warner Bros.|Arthur Penn|Warren Beatty|370|86|7.7|2|0|Faye Dunaway
Chinatown|1974|drama|Paramount|Roman Polanski|Jack Nicholson|150|98|8.1|1|0
Network|1976|drama|MGM|Sidney Lumet|Faye Dunaway|130|91|8.1|4|0
The French Connection|1971|action,drama|20th Century Fox|William Friedkin|Gene Hackman|300|97|7.7|5|1
Midnight Cowboy|1969|drama|United Artists|John Schlesinger|Dustin Hoffman|330|89|7.8|3|1|Jon Voight
Grease|1978|comedy|Paramount|Randal Kleiser|John Travolta|750|77|7.2|0|0|Olivia Newton-John
Saturday Night Fever|1977|drama|Paramount|John Badham|John Travolta|440|82|6.8|0|0
Blazing Saddles|1974|comedy|Warner Bros.|Mel Brooks|Cleavon Little|600|89|7.7|0|0
Young Frankenstein|1974|comedy|20th Century Fox|Mel Brooks|Gene Wilder|420|94|8.0|0|0
Caddyshack|1980|comedy|Orion|Harold Ramis|Chevy Chase|180|73|7.2|0|0
Airplane!|1980|comedy|Paramount|Jim Abrahams|Robert Hays|270|97|7.7|0|0
The Blues Brothers|1980|comedy|Universal|John Landis|John Belushi|170|72|7.9|0|0|Dan Aykroyd
Trading Places|1983|comedy|Paramount|John Landis|Eddie Murphy|240|88|7.5|0|0|Dan Aykroyd
Coming to America|1988|comedy|Paramount|John Landis|Eddie Murphy|310|73|7.1|0|0
Three Men and a Baby|1987|comedy|Disney|Leonard Nimoy|Tom Selleck|440|56|6.0|0|0
Splash|1984|comedy|Touchstone|Ron Howard|Tom Hanks|190|92|6.4|0|0
Planes, Trains and Automobiles|1987|comedy|Paramount|John Hughes|Steve Martin|120|92|7.6|0|0|John Candy
The Breakfast Club|1985|comedy,drama|Universal|John Hughes|Emilio Estevez|130|89|7.8|0|0
Sixteen Candles|1984|comedy|Universal|John Hughes|Molly Ringwald|60|86|7.0|0|0
When Harry Met Sally...|1989|comedy|Columbia|Rob Reiner|Billy Crystal|200|91|7.7|0|0|Meg Ryan
The Princess Bride|1987|comedy,scifi|20th Century Fox|Rob Reiner|Cary Elwes|70|97|8.0|0|0
Stand by Me|1986|drama|Columbia|Rob Reiner|Wil Wheaton|130|91|8.1|0|0
A Few Good Men|1992|drama|Columbia|Rob Reiner|Tom Cruise|300|83|7.7|0|0|Jack Nicholson
Misery|1990|horror|Columbia|Rob Reiner|Kathy Bates|130|90|7.8|1|0
Ace Ventura: Pet Detective|1994|comedy|Warner Bros.|Tom Shadyac|Jim Carrey|150|47|6.9|0|0
The Mask|1994|comedy|New Line|Chuck Russell|Jim Carrey|250|79|6.9|0|0
The Truman Show|1998|comedy,drama|Paramount|Peter Weir|Jim Carrey|240|94|8.2|0|0
Bruce Almighty|2003|comedy|Universal|Tom Shadyac|Jim Carrey|390|48|6.8|0|0
Happy Gilmore|1996|comedy|Universal|Dennis Dugan|Adam Sandler|80|62|7.0|0|0
The Waterboy|1998|comedy|Touchstone|Frank Coraci|Adam Sandler|300|33|6.1|0|0
Billy Madison|1995|comedy|Universal|Tamra Davis|Adam Sandler|50|47|6.4|0|0
Talladega Nights|2006|comedy|Columbia|Adam McKay|Will Ferrell|240|71|6.7|0|0
Step Brothers|2008|comedy|Columbia|Adam McKay|Will Ferrell|160|55|6.9|0|0|John C. Reilly
Old School|2003|comedy|DreamWorks|Todd Phillips|Luke Wilson|130|60|7.1|0|0|Will Ferrell
Zoolander|2001|comedy|Paramount|Ben Stiller|Ben Stiller|80|64|6.5|0|0
Dodgeball|2004|comedy|20th Century Fox|Rawson Marshall Thurber|Vince Vaughn|190|70|6.7|0|0|Ben Stiller
The 40-Year-Old Virgin|2005|comedy|Universal|Judd Apatow|Steve Carell|170|85|7.1|0|0
Knocked Up|2007|comedy|Universal|Judd Apatow|Seth Rogen|230|89|6.9|0|0
Tropic Thunder|2008|comedy,action|DreamWorks|Ben Stiller|Ben Stiller|170|82|7.1|0|0|Robert Downey Jr.
21 Jump Street|2012|comedy,action|Columbia|Phil Lord & Christopher Miller|Jonah Hill|170|85|7.2|0|0|Channing Tatum
Crazy Rich Asians|2018|comedy|Warner Bros.|Jon M. Chu|Constance Wu|210|91|6.9|0|0
Napoleon Dynamite|2004|comedy|Fox Searchlight|Jared Hess|Jon Heder|70|72|6.9|0|0
Little Miss Sunshine|2006|comedy,drama|Fox Searchlight|Jonathan Dayton & Valerie Faris|Abigail Breslin|90|91|7.8|2|0
Juno|2007|comedy,drama|Fox Searchlight|Jason Reitman|Elliot Page|210|94|7.4|1|0
The Grand Budapest Hotel|2014|comedy|Fox Searchlight|Wes Anderson|Ralph Fiennes|75|92|8.1|4|0
Jumanji: Welcome to the Jungle|2017|comedy,action|Sony|Jake Kasdan|Dwayne Johnson|490|76|6.9|0|0|Kevin Hart
Night at the Museum|2006|comedy,family|20th Century Fox|Shawn Levy|Ben Stiller|340|44|6.5|0|0
Free Guy|2021|comedy,action|20th Century Studios|Shawn Levy|Ryan Reynolds|140|80|7.1|0|0
The Nice Guys|2016|comedy,action|Warner Bros.|Shane Black|Russell Crowe|42|92|7.4|0|0|Ryan Gosling
Get Smart|2008|comedy,action|Warner Bros.|Peter Segal|Steve Carell|190|51|6.5|0|0
Nightmare on Elm Street|1984|horror|New Line|Wes Craven|Heather Langenkamp|70|95|7.4|0|0
Friday the 13th|1980|horror|Paramount|Sean S. Cunningham|Betsy Palmer|150|64|6.4|0|0
The Texas Chain Saw Massacre|1974|horror|Bryanston|Tobe Hooper|Marilyn Burns|130|85|7.4|0|0
Rosemary's Baby|1968|horror|Paramount|Roman Polanski|Mia Farrow|260|96|8.0|1|0
Carrie|1976|horror|United Artists|Brian De Palma|Sissy Spacek|130|93|7.4|0|0
The Omen|1976|horror|20th Century Fox|Richard Donner|Gregory Peck|250|86|7.5|1|0
Night of the Living Dead|1968|horror|Continental|George A. Romero|Duane Jones|50|96|7.8|0|0
The Thing|1982|horror,scifi|Universal|John Carpenter|Kurt Russell|50|85|8.2|0|0
Us|2019|horror|Universal|Jordan Peele|Lupita Nyong'o|200|93|6.8|0|0
Nope|2022|horror,scifi|Universal|Jordan Peele|Daniel Kaluuya|135|83|6.8|0|0
The Others|2001|horror|Dimension|Alejandro Amenábar|Nicole Kidman|160|84|7.6|0|0
Signs|2002|horror,scifi|Touchstone|M. Night Shyamalan|Mel Gibson|380|74|6.8|0|0
Split|2017|horror|Universal|M. Night Shyamalan|James McAvoy|165|78|7.3|0|0
Saw|2004|horror|Lionsgate|James Wan|Cary Elwes|85|50|7.6|0|0
Insidious|2011|horror|FilmDistrict|James Wan|Patrick Wilson|80|66|6.8|0|0
Final Destination|2000|horror|New Line|James Wong|Devon Sawa|85|35|6.7|0|0
Talk to Me|2023|horror|A24|Danny & Michael Philippou|Sophia Wilde|50|94|7.1|0|0
Barbarian|2022|horror|20th Century Studios|Zach Cregger|Georgina Campbell|45|92|7.0|0|0
Smile|2022|horror|Paramount|Parker Finn|Sosie Bacon|110|80|6.5|0|0
Nosferatu|2024|horror|Focus Features|Robert Eggers|Lily-Rose Depp|95|85|7.2|0|0
Zodiac|2007|horror,drama|Paramount|David Fincher|Jake Gyllenhaal|50|90|7.7|0|0
Nightcrawler|2014|horror,drama|Open Road|Dan Gilroy|Jake Gyllenhaal|42|95|7.8|0|0
Prisoners|2013|horror,drama|Warner Bros.|Denis Villeneuve|Hugh Jackman|80|81|8.1|0|0|Jake Gyllenhaal
Arrival|2016|scifi,drama|Paramount|Denis Villeneuve|Amy Adams|130|94|7.9|1|0
Blade Runner 2049|2017|scifi|Warner Bros.|Denis Villeneuve|Ryan Gosling|115|88|8.0|2|0
Dune|2021|scifi|Warner Bros.|Denis Villeneuve|Timothée Chalamet|120|83|8.0|6|0
Sicario|2015|action,drama|Lionsgate|Denis Villeneuve|Emily Blunt|60|92|7.6|0|0
The Fifth Element|1997|scifi,action|Columbia|Luc Besson|Bruce Willis|130|71|7.6|0|0
Starship Troopers|1997|scifi,action|TriStar|Paul Verhoeven|Casper Van Dien|100|72|7.3|0|0
District 9|2009|scifi|TriStar|Neill Blomkamp|Sharlto Copley|150|90|7.9|0|0
Minority Report|2002|scifi,action|20th Century Fox|Steven Spielberg|Tom Cruise|210|90|7.6|0|0
War of the Worlds|2005|scifi|Paramount|Steven Spielberg|Tom Cruise|380|76|6.5|0|0
Ready Player One|2018|scifi,action|Warner Bros.|Steven Spielberg|Tye Sheridan|160|72|7.4|0|0
Back to the Future Part II|1989|scifi,comedy|Universal|Robert Zemeckis|Michael J. Fox|280|63|7.8|0|0
Contact|1997|scifi,drama|Warner Bros.|Robert Zemeckis|Jodie Foster|190|75|7.5|0|0
Cast Away|2000|drama|20th Century Fox|Robert Zemeckis|Tom Hanks|380|89|7.8|0|0
Who Framed Roger Rabbit|1988|comedy,family|Touchstone|Robert Zemeckis|Bob Hoskins|340|97|7.7|3|0
Apollo 13|1995|drama|Universal|Ron Howard|Tom Hanks|330|96|7.7|2|0
The Green Mile|1999|drama|Warner Bros.|Frank Darabont|Tom Hanks|230|79|8.6|0|0
Philadelphia|1993|drama|TriStar|Jonathan Demme|Tom Hanks|160|80|7.7|2|0|Denzel Washington
Training Day|2001|drama|Warner Bros.|Antoine Fuqua|Denzel Washington|120|73|7.7|1|0
Glory|1989|drama|TriStar|Edward Zwick|Matthew Broderick|65|94|7.8|3|0|Denzel Washington
Remember the Titans|2000|drama|Disney|Boaz Yakin|Denzel Washington|200|73|7.8|0|0
American Gangster|2007|drama|Universal|Ridley Scott|Denzel Washington|180|80|7.8|0|0
Malcolm X|1992|drama|Warner Bros.|Spike Lee|Denzel Washington|105|88|7.7|0|0
Do the Right Thing|1989|drama|Universal|Spike Lee|Spike Lee|65|92|7.5|0|0
Boyz n the Hood|1991|drama|Columbia|John Singleton|Cuba Gooding Jr.|120|96|7.8|0|0
Friday|1995|comedy|New Line|F. Gary Gray|Ice Cube|60|78|7.2|0|0|Chris Tucker
Straight Outta Compton|2015|drama|Universal|F. Gary Gray|O'Shea Jackson Jr.|200|88|7.8|0|0
Ray|2004|drama|Universal|Taylor Hackford|Jamie Foxx|120|80|7.7|2|0
Walk the Line|2005|drama|20th Century Fox|James Mangold|Joaquin Phoenix|180|82|7.8|1|0|Reese Witherspoon
Elvis|2022|drama|Warner Bros.|Baz Luhrmann|Austin Butler|170|77|7.3|0|0
Moulin Rouge!|2001|drama,comedy|20th Century Fox|Baz Luhrmann|Nicole Kidman|85|75|7.6|2|0|Ewan McGregor
The Great Gatsby|2013|drama|Warner Bros.|Baz Luhrmann|Leonardo DiCaprio|190|48|7.2|2|0
Whiplash|2014|drama|Sony|Damien Chazelle|Miles Teller|17|94|8.5|3|0|J.K. Simmons
The Greatest Showman|2017|drama,family|20th Century Fox|Michael Gracey|Hugh Jackman|210|57|7.5|0|0
Rocketman|2019|drama|Paramount|Dexter Fletcher|Taron Egerton|115|89|7.3|1|0
Les Misérables|2012|drama|Universal|Tom Hooper|Hugh Jackman|190|69|7.6|3|0|Anne Hathaway
Dreamgirls|2006|drama|DreamWorks|Bill Condon|Jamie Foxx|140|78|6.5|2|0|Beyoncé
Hidden Figures|2016|drama|20th Century Fox|Theodore Melfi|Taraji P. Henson|210|93|7.8|0|0
The Help|2011|drama|Disney|Tate Taylor|Viola Davis|230|76|8.1|1|0|Emma Stone
Toy Story 2|1999|family,comedy|Pixar|John Lasseter|Tom Hanks|420|100|7.9|0|0
Toy Story 4|2019|family,comedy|Pixar|Josh Cooley|Tom Hanks|490|97|7.7|1|0
Monsters, Inc.|2001|family,comedy|Pixar|Pete Docter|Billy Crystal|440|96|8.1|1|0|John Goodman
WALL-E|2008|family,scifi|Pixar|Andrew Stanton|Ben Burtt|290|95|8.4|1|0
Ratatouille|2007|family,comedy|Pixar|Brad Bird|Patton Oswalt|280|96|8.1|1|0
Cars|2006|family|Pixar|John Lasseter|Owen Wilson|340|75|7.2|0|0
Finding Dory|2016|family|Pixar|Andrew Stanton|Ellen DeGeneres|560|94|7.2|0|0
Soul|2020|family,drama|Pixar|Pete Docter|Jamie Foxx|2|95|8.0|2|0
Encanto|2021|family|Disney|Byron Howard|Stephanie Beatriz|105|91|7.2|1|0
Tangled|2010|family|Disney|Byron Howard|Mandy Moore|270|89|7.7|0|0
Big Hero 6|2014|family,action|Disney|Don Hall|Ryan Potter|280|90|7.8|1|0
Wreck-It Ralph|2012|family,comedy|Disney|Rich Moore|John C. Reilly|240|87|7.7|0|0
The Little Mermaid|1989|family|Disney|Ron Clements|Jodi Benson|200|93|7.6|2|0
Cinderella|1950|family|Disney|Clyde Geronimi|Ilene Woods|500|95|7.3|0|0
Pinocchio|1940|family|Disney|Ben Sharpsteen|Dickie Jones|420|100|7.4|2|0
Lady and the Tramp|1955|family|Disney|Clyde Geronimi|Barbara Luddy|500|93|7.3|0|0
Mulan|1998|family,action|Disney|Tony Bancroft|Ming-Na Wen|210|86|7.7|0|0
Tarzan|1999|family|Disney|Kevin Lima|Tony Goldwyn|280|88|7.3|1|0
Kung Fu Panda|2008|family,action|DreamWorks|Mark Osborne|Jack Black|300|87|7.6|0|0
How to Train Your Dragon|2010|family,action|DreamWorks|Dean DeBlois|Jay Baruchel|290|99|8.1|0|0
Madagascar|2005|family,comedy|DreamWorks|Eric Darnell|Ben Stiller|300|55|6.9|0|0
Minions|2015|family,comedy|Universal|Kyle Balda|Sandra Bullock|400|56|6.4|0|0
Despicable Me|2010|family,comedy|Universal|Pierre Coffin|Steve Carell|330|81|7.6|0|0
The Secret Life of Pets|2016|family,comedy|Universal|Chris Renaud|Louis C.K.|440|72|6.5|0|0
The Lego Movie|2014|family,comedy|Warner Bros.|Phil Lord & Christopher Miller|Chris Pratt|330|96|7.7|0|0
Spider-Man: Across the Spider-Verse|2023|family,action|Sony|Joaquim Dos Santos|Shameik Moore|400|95|8.5|0|0
Ice Age|2002|family,comedy|20th Century Fox|Chris Wedge|Ray Romano|290|77|7.5|0|0
Chicken Run|2000|family,comedy|DreamWorks|Peter Lord|Mel Gibson|180|97|7.0|0|0
The Wild Robot|2024|family,scifi|DreamWorks|Chris Sanders|Lupita Nyong'o|145|97|8.2|0|0
Jumanji|1995|family,scifi|TriStar|Joe Johnston|Robin Williams|200|52|7.1|0|0
Hook|1991|family,scifi|TriStar|Steven Spielberg|Robin Williams|240|29|6.8|0|0|Dustin Hoffman
The Goonies|1985|family,action|Warner Bros.|Richard Donner|Sean Astin|160|77|7.7|0|0
Honey, I Shrunk the Kids|1989|family,comedy|Disney|Joe Johnston|Rick Moranis|290|78|6.4|0|0
Babe|1995|family|Universal|Chris Noonan|James Cromwell|130|97|6.9|1|0
Paddington 2|2017|family,comedy|Warner Bros.|Paul King|Hugh Bonneville|50|99|7.8|0|0
Willy Wonka & the Chocolate Factory|1971|family|Paramount|Mel Stuart|Gene Wilder|25|90|7.8|0|0
The NeverEnding Story|1984|family,scifi|Warner Bros.|Wolfgang Petersen|Barret Oliver|50|81|7.4|0|0
Charlie and the Chocolate Factory|2005|family,comedy|Warner Bros.|Tim Burton|Johnny Depp|330|83|6.7|0|0
Edward Scissorhands|1990|drama,scifi|20th Century Fox|Tim Burton|Johnny Depp|110|90|7.9|0|0
Beetlejuice|1988|comedy,horror|Warner Bros.|Tim Burton|Michael Keaton|170|85|7.5|1|0
F1|2025|action,drama|Apple|Joseph Kosinski|Brad Pitt|190|83|7.7|0|0
Gladiator II|2024|action,drama|Paramount|Ridley Scott|Paul Mescal|175|71|6.6|0|0
Twisters|2024|action|Universal|Lee Isaac Chung|Glen Powell|270|75|6.5|0|0
Anyone but You|2023|comedy|Columbia|Will Gluck|Sydney Sweeney|90|53|6.1|0|0|Glen Powell
Wonka|2023|family,comedy|Warner Bros.|Paul King|Timothée Chalamet|225|82|7.0|0|0
A Complete Unknown|2024|drama|Searchlight|James Mangold|Timothée Chalamet|78|82|7.3|0|0
Conclave|2024|drama|Focus Features|Edward Berger|Ralph Fiennes|33|93|7.4|1|0
Anora|2024|comedy,drama|Neon|Sean Baker|Mikey Madison|20|93|7.6|5|1
Weapons|2025|horror|Warner Bros.|Zach Cregger|Julia Garner|150|94|7.6|0|0
Guardians of the Galaxy Vol. 3|2023|action,comedy|Disney|James Gunn|Chris Pratt|370|82|7.9|0|0
Mission: Impossible – Ghost Protocol|2011|action|Paramount|Brad Bird|Tom Cruise|290|93|7.4|0|0
Mission: Impossible – Rogue Nation|2015|action|Paramount|Christopher McQuarrie|Tom Cruise|250|94|7.4|0|0
Collateral|2004|action,horror|DreamWorks|Michael Mann|Tom Cruise|150|86|7.5|0|0
Jack Reacher|2012|action|Paramount|Christopher McQuarrie|Tom Cruise|110|63|7.0|0|0
Oblivion|2013|action,scifi|Universal|Joseph Kosinski|Tom Cruise|120|54|7.0|0|0
The Last Samurai|2003|action,drama|Warner Bros.|Edward Zwick|Tom Cruise|190|66|7.8|0|0
Vanilla Sky|2001|drama,scifi|Paramount|Cameron Crowe|Tom Cruise|160|43|6.9|0|0
John Wick: Chapter 2|2017|action|Lionsgate|Chad Stahelski|Keanu Reeves|115|89|7.4|0|0
John Wick: Chapter 3 – Parabellum|2019|action|Lionsgate|Chad Stahelski|Keanu Reeves|200|89|7.4|0|0
John Wick: Chapter 4|2023|action|Lionsgate|Chad Stahelski|Keanu Reeves|200|94|7.7|0|0
The Matrix Reloaded|2003|action,scifi|Warner Bros.|The Wachowskis|Keanu Reeves|440|74|7.2|0|0
Constantine|2005|horror,scifi|Warner Bros.|Francis Lawrence|Keanu Reeves|125|46|7.0|0|0
Taken|2008|action|20th Century Fox|Pierre Morel|Liam Neeson|220|59|7.8|0|0
The Equalizer|2014|action|Columbia|Antoine Fuqua|Denzel Washington|130|60|7.2|0|0
Man on Fire|2004|action,drama|20th Century Fox|Tony Scott|Denzel Washington|125|39|7.7|0|0
Inside Man|2006|drama,horror|Universal|Spike Lee|Denzel Washington|140|86|7.6|0|0
Flight|2012|drama|Paramount|Robert Zemeckis|Denzel Washington|125|78|7.3|0|0
Fences|2016|drama|Paramount|Denzel Washington|Denzel Washington|75|92|7.2|1|0
The Pelican Brief|1993|drama,horror|Warner Bros.|Alan J. Pakula|Julia Roberts|230|56|6.6|0|0
Crimson Tide|1995|action,drama|Hollywood Pictures|Tony Scott|Denzel Washington|185|88|7.3|0|0
Enemy of the State|1998|action,horror|Touchstone|Tony Scott|Will Smith|200|71|7.3|0|0
Bad Boys II|2003|action,comedy|Columbia|Michael Bay|Will Smith|210|23|6.6|0|0
I Am Legend|2007|action,scifi,horror|Warner Bros.|Francis Lawrence|Will Smith|380|68|7.2|0|0
Hancock|2008|action,comedy,scifi|Columbia|Peter Berg|Will Smith|330|41|6.4|0|0
The Pursuit of Happyness|2006|drama|Columbia|Gabriele Muccino|Will Smith|230|67|8.0|0|0
Hitch|2005|comedy|Columbia|Andy Tennant|Will Smith|260|69|6.6|0|0
King Richard|2021|drama|Warner Bros.|Reinaldo Marcus Green|Will Smith|17|90|7.5|1|0
Ali|2001|drama|Columbia|Michael Mann|Will Smith|100|67|6.8|0|0
Men in Black II|2002|action,comedy,scifi|Columbia|Barry Sonnenfeld|Will Smith|300|39|6.2|0|0
Bad Boys for Life|2020|action,comedy|Columbia|Adil & Bilall|Will Smith|240|77|6.5|0|0
Gemini Man|2019|action,scifi|Paramount|Ang Lee|Will Smith|55|26|5.7|0|0
Lethal Weapon 2|1989|action,comedy|Warner Bros.|Richard Donner|Mel Gibson|380|82|7.2|0|0
Mad Max 2: The Road Warrior|1981|action,scifi|Warner Bros.|George Miller|Mel Gibson|80|94|7.6|0|0
Ransom|1996|drama,horror|Touchstone|Ron Howard|Mel Gibson|260|74|6.7|0|0
The Patriot|2000|action,drama|Columbia|Roland Emmerich|Mel Gibson|200|62|7.2|0|0
Hacksaw Ridge|2016|action,drama|Lionsgate|Mel Gibson|Andrew Garfield|80|84|8.1|2|0
Apocalypto|2006|action,drama|Touchstone|Mel Gibson|Rudy Youngblood|80|65|7.8|0|0
Die Hard with a Vengeance|1995|action|20th Century Fox|John McTiernan|Bruce Willis|210|59|7.6|0|0
Unbreakable|2000|drama,scifi|Touchstone|M. Night Shyamalan|Bruce Willis|170|70|7.3|0|0
Looper|2012|action,scifi|TriStar|Rian Johnson|Joseph Gordon-Levitt|85|93|7.4|0|0
Sin City|2005|action,horror|Dimension|Robert Rodriguez|Bruce Willis|115|78|8.0|0|0
12 Monkeys|1995|scifi,horror|Universal|Terry Gilliam|Bruce Willis|120|88|8.0|0|0
Terminator 3: Rise of the Machines|2003|action,scifi|Warner Bros.|Jonathan Mostow|Arnold Schwarzenegger|240|70|6.3|0|0
Commando|1985|action|20th Century Fox|Mark L. Lester|Arnold Schwarzenegger|95|67|6.7|0|0
Kindergarten Cop|1990|comedy,action|Universal|Ivan Reitman|Arnold Schwarzenegger|210|53|6.2|0|0
Twins|1988|comedy|Universal|Ivan Reitman|Arnold Schwarzenegger|260|38|6.1|0|0
Conan the Barbarian|1982|action,scifi|Universal|John Milius|Arnold Schwarzenegger|130|70|6.9|0|0
Eraser|1996|action|Warner Bros.|Chuck Russell|Arnold Schwarzenegger|180|37|6.1|0|0
Cliffhanger|1993|action|TriStar|Renny Harlin|Sylvester Stallone|200|69|6.5|0|0
Demolition Man|1993|action,scifi|Warner Bros.|Marco Brambilla|Sylvester Stallone|150|61|6.7|0|0
Rocky II|1979|drama|United Artists|Sylvester Stallone|Sylvester Stallone|300|71|7.3|0|0
Rocky III|1982|drama|United Artists|Sylvester Stallone|Sylvester Stallone|330|64|6.8|0|0
Creed II|2018|drama|MGM|Steven Caple Jr.|Michael B. Jordan|130|83|7.1|0|0
The Expendables|2010|action|Lionsgate|Sylvester Stallone|Sylvester Stallone|135|42|6.4|0|0
Under Siege|1992|action|Warner Bros.|Andrew Davis|Steven Seagal|170|79|6.5|0|0
Bloodsport|1988|action|Cannon|Newt Arnold|Jean-Claude Van Damme|30|40|6.8|0|0
Road House|1989|action|MGM|Rowdy Herrington|Patrick Swayze|70|40|6.6|0|0
Dirty Dancing|1987|drama|Vestron|Emile Ardolino|Patrick Swayze|170|72|7.0|0|0
Ghost|1990|drama,scifi|Paramount|Jerry Zucker|Patrick Swayze|500|75|7.1|2|0
The Bodyguard|1992|drama|Warner Bros.|Mick Jackson|Kevin Costner|260|36|6.4|0|0
Field of Dreams|1989|drama,scifi|Universal|Phil Alden Robinson|Kevin Costner|150|87|7.5|0|0
Robin Hood: Prince of Thieves|1991|action|Warner Bros.|Kevin Reynolds|Kevin Costner|340|51|6.9|0|0
JFK|1991|drama|Warner Bros.|Oliver Stone|Kevin Costner|160|83|8.0|2|0
Bull Durham|1988|comedy|Orion|Ron Shelton|Kevin Costner|110|97|7.0|0|0
Waterworld|1995|action,scifi|Universal|Kevin Reynolds|Kevin Costner|170|46|6.3|0|0
Patriot Games|1992|action,drama|Paramount|Phillip Noyce|Harrison Ford|190|72|6.9|0|0
Clear and Present Danger|1994|action,drama|Paramount|Phillip Noyce|Harrison Ford|240|82|6.9|0|0
The Hunt for Red October|1990|action,drama|Paramount|John McTiernan|Sean Connery|300|89|7.6|1|0
Witness|1985|drama,horror|Paramount|Peter Weir|Harrison Ford|160|93|7.4|2|0
What Lies Beneath|2000|horror|DreamWorks|Robert Zemeckis|Harrison Ford|240|46|6.6|0|0
Indiana Jones and the Kingdom of the Crystal Skull|2008|action|Paramount|Steven Spielberg|Harrison Ford|440|77|6.2|0|0
Star Wars: Episode I – The Phantom Menace|1999|action,scifi|20th Century Fox|George Lucas|Liam Neeson|860|52|6.5|0|0
Star Wars: Episode III – Revenge of the Sith|2005|action,scifi|20th Century Fox|George Lucas|Ewan McGregor|560|80|7.6|0|0
Rogue One: A Star Wars Story|2016|action,scifi|Disney|Gareth Edwards|Felicity Jones|670|84|7.8|0|0
Star Wars: The Last Jedi|2017|action,scifi|Disney|Rian Johnson|Daisy Ridley|800|91|6.9|0|0
Jurassic World: Fallen Kingdom|2018|action,scifi|Universal|J. A. Bayona|Chris Pratt|500|47|6.1|0|0
The Lost World: Jurassic Park|1997|action,scifi|Universal|Steven Spielberg|Jeff Goldblum|470|53|6.6|0|0
Jurassic Park III|2001|action,scifi|Universal|Joe Johnston|Sam Neill|300|49|5.9|0|0
Avengers: Age of Ultron|2015|action,scifi|Disney|Joss Whedon|Robert Downey Jr.|560|76|7.3|0|0
Captain America: Civil War|2016|action,scifi|Disney|Russo Brothers|Chris Evans|500|90|7.8|0|0
Doctor Strange|2016|action,scifi|Disney|Scott Derrickson|Benedict Cumberbatch|300|89|7.5|0|0
Ant-Man|2015|action,comedy,scifi|Disney|Peyton Reed|Paul Rudd|220|83|7.3|0|0
Spider-Man: Homecoming|2017|action,scifi|Sony|Jon Watts|Tom Holland|400|92|7.4|0|0
Iron Man 2|2010|action,scifi|Paramount|Jon Favreau|Robert Downey Jr.|420|72|6.9|0|0
Iron Man 3|2013|action,scifi|Disney|Shane Black|Robert Downey Jr.|530|79|7.1|0|0
Thor|2011|action,scifi|Paramount|Kenneth Branagh|Chris Hemsworth|240|77|7.0|0|0
Captain America: The First Avenger|2011|action,scifi|Paramount|Joe Johnston|Chris Evans|230|80|6.9|0|0
Guardians of the Galaxy Vol. 2|2017|action,comedy,scifi|Disney|James Gunn|Chris Pratt|470|85|7.6|0|0
Black Panther: Wakanda Forever|2022|action,scifi|Disney|Ryan Coogler|Letitia Wright|480|84|6.7|1|0
Shang-Chi and the Legend of the Ten Rings|2021|action,scifi|Disney|Destin Daniel Cretton|Simu Liu|245|91|7.4|0|0
Deadpool 2|2018|action,comedy|20th Century Fox|David Leitch|Ryan Reynolds|360|84|7.6|0|0
X-Men|2000|action,scifi|20th Century Fox|Bryan Singer|Hugh Jackman|260|82|7.3|0|0
X2|2003|action,scifi|20th Century Fox|Bryan Singer|Hugh Jackman|310|85|7.4|0|0
X-Men: First Class|2011|action,scifi|20th Century Fox|Matthew Vaughn|James McAvoy|190|86|7.7|0|0
Man of Steel|2013|action,scifi|Warner Bros.|Zack Snyder|Henry Cavill|380|56|7.1|0|0
Batman v Superman: Dawn of Justice|2016|action,scifi|Warner Bros.|Zack Snyder|Ben Affleck|410|29|6.5|0|0
Batman Returns|1992|action,scifi|Warner Bros.|Tim Burton|Michael Keaton|340|81|7.1|0|0
Superman II|1980|action,scifi|Warner Bros.|Richard Lester|Christopher Reeve|380|83|6.8|0|0
The Crow|1994|action,horror|Miramax|Alex Proyas|Brandon Lee|100|85|7.5|0|0
Watchmen|2009|action,scifi|Warner Bros.|Zack Snyder|Patrick Wilson|150|65|7.6|0|0
300|2006|action|Warner Bros.|Zack Snyder|Gerard Butler|330|61|7.6|0|0
Kingsman: The Secret Service|2014|action,comedy|20th Century Fox|Matthew Vaughn|Taron Egerton|160|75|7.7|0|0
Kick-Ass|2010|action,comedy|Lionsgate|Matthew Vaughn|Aaron Taylor-Johnson|70|76|7.6|0|0
Baby Driver|2017|action|Sony|Edgar Wright|Ansel Elgort|130|92|7.5|0|0
Shaun of the Dead|2004|comedy,horror|Focus Features|Edgar Wright|Simon Pegg|20|92|7.9|0|0
Hot Fuzz|2007|action,comedy|Focus Features|Edgar Wright|Simon Pegg|35|91|7.8|0|0
Scott Pilgrim vs. the World|2010|action,comedy|Universal|Edgar Wright|Michael Cera|45|82|7.5|0|0
Tenet|2020|action,scifi|Warner Bros.|Christopher Nolan|John David Washington|70|69|7.3|1|0
Insomnia|2002|drama,horror|Warner Bros.|Christopher Nolan|Al Pacino|110|92|7.2|0|0
Bullet Train|2022|action,comedy|Sony|David Leitch|Brad Pitt|110|54|7.3|0|0
Mr. & Mrs. Smith|2005|action,comedy|20th Century Fox|Doug Liman|Brad Pitt|290|60|6.5|0|0
Troy|2004|action,drama|Warner Bros.|Wolfgang Petersen|Brad Pitt|210|53|7.3|0|0
Ocean's Eleven|2001|comedy,drama|Warner Bros.|Steven Soderbergh|George Clooney|300|83|7.7|0|0
Ocean's Twelve|2004|comedy|Warner Bros.|Steven Soderbergh|George Clooney|190|55|6.5|0|0
Moneyball|2011|drama|Columbia|Bennett Miller|Brad Pitt|110|94|7.6|0|0
World War Z|2013|action,horror|Paramount|Marc Forster|Brad Pitt|270|80|7.0|0|0
Fury|2014|action,drama|Columbia|David Ayer|Brad Pitt|110|76|7.6|0|0
Legends of the Fall|1994|drama|TriStar|Edward Zwick|Brad Pitt|140|61|7.5|1|0
Interview with the Vampire|1994|drama,horror|Warner Bros.|Neil Jordan|Tom Cruise|210|65|7.6|0|0
The Curious Case of Benjamin Button|2008|drama,scifi|Paramount|David Fincher|Brad Pitt|170|71|7.8|3|0
O Brother, Where Art Thou?|2000|comedy|Touchstone|Coen Brothers|George Clooney|85|78|7.7|0|0
The Big Lebowski|1998|comedy|Gramercy|Coen Brothers|Jeff Bridges|35|79|8.1|0|0
Up in the Air|2009|comedy,drama|Paramount|Jason Reitman|George Clooney|110|90|7.4|0|0
Michael Clayton|2007|drama,horror|Warner Bros.|Tony Gilroy|George Clooney|70|90|7.2|1|0
Three Kings|1999|action,comedy|Warner Bros.|David O. Russell|George Clooney|100|94|7.1|0|0
The Perfect Storm|2000|action,drama|Warner Bros.|Wolfgang Petersen|George Clooney|300|47|6.5|0|0
Silver Linings Playbook|2012|comedy,drama|The Weinstein Company|David O. Russell|Bradley Cooper|170|92|7.7|1|0
American Hustle|2013|comedy,drama|Columbia|David O. Russell|Christian Bale|200|92|7.2|0|0
The Fighter|2010|drama|Paramount|David O. Russell|Mark Wahlberg|130|91|7.8|2|0
Ford v Ferrari|2019|action,drama|20th Century Fox|James Mangold|Matt Damon|130|92|8.1|2|0
The Machinist|2004|drama,horror|Paramount Classics|Brad Anderson|Christian Bale|2|77|7.6|0|0
American Psycho|2000|horror,comedy|Lionsgate|Mary Harron|Christian Bale|25|69|7.6|0|0
3:10 to Yuma|2007|action,drama|Lionsgate|James Mangold|Russell Crowe|80|89|7.6|0|0
Walk Hard: The Dewey Cox Story|2007|comedy|Columbia|Jake Kasdan|John C. Reilly|30|74|6.7|0|0
L.A. Confidential|1997|drama,horror|Warner Bros.|Curtis Hanson|Russell Crowe|100|99|8.2|2|0
Master and Commander: The Far Side of the World|2003|action,drama|20th Century Fox|Peter Weir|Russell Crowe|150|85|7.4|2|0
Cinderella Man|2005|drama|Universal|Ron Howard|Russell Crowe|95|80|8.0|0|0
The Insider|1999|drama|Touchstone|Michael Mann|Al Pacino|55|96|7.8|0|0
Scent of a Woman|1992|drama|Universal|Martin Brest|Al Pacino|130|88|8.0|1|0
Dog Day Afternoon|1975|drama,horror|Warner Bros.|Sidney Lumet|Al Pacino|240|95|8.0|1|0
Serpico|1973|drama|Paramount|Sidney Lumet|Al Pacino|150|90|7.7|0|0
The Godfather Part III|1990|drama|Paramount|Francis Ford Coppola|Al Pacino|150|67|7.6|0|0
Donnie Brasco|1997|drama|TriStar|Mike Newell|Johnny Depp|80|88|7.7|0|0
Sleepy Hollow|1999|horror,scifi|Paramount|Tim Burton|Johnny Depp|170|69|7.3|1|0
Pirates of the Caribbean: At World's End|2007|action,scifi|Disney|Gore Verbinski|Johnny Depp|450|44|7.1|0|0
Alice in Wonderland|2010|scifi,family|Disney|Tim Burton|Johnny Depp|470|51|6.4|2|0
Blow|2001|drama|New Line|Ted Demme|Johnny Depp|90|54|7.6|0|0
Cape Fear|1991|horror|Universal|Martin Scorsese|Robert De Niro|170|75|7.3|0|0
Analyze This|1999|comedy|Warner Bros.|Harold Ramis|Robert De Niro|180|69|6.7|0|0
Midnight Run|1988|action,comedy|Universal|Martin Brest|Robert De Niro|80|95|7.5|0|0
A Bronx Tale|1993|drama|Savoy|Robert De Niro|Robert De Niro|35|96|7.8|0|0
The King of Comedy|1982|comedy,drama|20th Century Fox|Martin Scorsese|Robert De Niro|7|90|7.8|0|0
Mean Streets|1973|drama|Warner Bros.|Martin Scorsese|Harvey Keitel|15|94|7.2|0|0
Gangs of New York|2002|drama|Miramax|Martin Scorsese|Leonardo DiCaprio|130|72|7.5|0|0
Blood Diamond|2006|action,drama|Warner Bros.|Edward Zwick|Leonardo DiCaprio|95|63|8.0|0|0
Revolutionary Road|2008|drama|Paramount Vantage|Sam Mendes|Leonardo DiCaprio|35|67|7.3|0|0
Romeo + Juliet|1996|drama|20th Century Fox|Baz Luhrmann|Leonardo DiCaprio|100|72|6.7|0|0
The Beach|2000|drama|20th Century Fox|Danny Boyle|Leonardo DiCaprio|65|20|6.6|0|0
Don't Look Up|2021|comedy,scifi|Netflix|Adam McKay|Leonardo DiCaprio|1|56|7.2|0|0
The Big Short|2015|comedy,drama|Paramount|Adam McKay|Christian Bale|90|89|7.8|1|0
1917|2019|action,drama|Universal|Sam Mendes|George MacKay|170|88|8.2|3|0
Spectre|2015|action|Columbia|Sam Mendes|Daniel Craig|250|63|6.8|1|0
No Time to Die|2021|action|MGM|Cary Joji Fukunaga|Daniel Craig|180|83|7.3|1|0
GoldenEye|1995|action|MGM|Martin Campbell|Pierce Brosnan|220|80|7.2|0|0
Dr. No|1962|action|United Artists|Terence Young|Sean Connery|170|95|7.2|0|0
From Russia with Love|1963|action|United Artists|Terence Young|Sean Connery|220|97|7.3|0|0
Thunderball|1965|action|United Artists|Terence Young|Sean Connery|480|85|6.9|1|0
The Spy Who Loved Me|1977|action|United Artists|Lewis Gilbert|Roger Moore|180|81|7.1|0|0
Glass Onion: A Knives Out Mystery|2022|comedy,horror|Netflix|Rian Johnson|Daniel Craig|20|92|7.1|0|0
Logan Lucky|2017|comedy|Bleecker Street|Steven Soderbergh|Channing Tatum|35|92|7.0|0|0
Magic Mike|2012|comedy,drama|Warner Bros.|Steven Soderbergh|Channing Tatum|160|80|6.1|0|0
22 Jump Street|2014|action,comedy|Columbia|Phil Lord & Christopher Miller|Jonah Hill|240|84|7.0|0|0
Neighbors|2014|comedy|Universal|Nicholas Stoller|Seth Rogen|190|73|6.3|0|0
Pineapple Express|2008|action,comedy|Columbia|David Gordon Green|Seth Rogen|135|68|6.9|0|0
This Is the End|2013|comedy,horror|Columbia|Seth Rogen & Evan Goldberg|Seth Rogen|135|83|6.6|0|0
Forgetting Sarah Marshall|2008|comedy|Universal|Nicholas Stoller|Jason Segel|90|83|7.1|0|0
The Other Guys|2010|action,comedy|Columbia|Adam McKay|Will Ferrell|165|78|6.6|0|0
Blades of Glory|2007|comedy|Paramount|Will Speck & Josh Gordon|Will Ferrell|170|69|6.3|0|0
Horrible Bosses|2011|comedy|Warner Bros.|Seth Gordon|Jason Bateman|160|69|6.9|0|0
We're the Millers|2013|comedy|Warner Bros.|Rawson Marshall Thurber|Jennifer Aniston|200|48|7.0|0|0
Game Night|2018|comedy|Warner Bros.|John Francis Daley & Jonathan Goldstein|Jason Bateman|85|85|6.9|0|0
Crazy, Stupid, Love|2011|comedy,drama|Warner Bros.|Glenn Ficarra & John Requa|Steve Carell|115|78|7.4|0|0
Easy A|2010|comedy|Columbia|Will Gluck|Emma Stone|80|86|7.0|0|0
Booksmart|2019|comedy|United Artists|Olivia Wilde|Beanie Feldstein|8|96|7.1|0|0
10 Things I Hate About You|1999|comedy|Touchstone|Gil Junger|Heath Ledger|70|71|7.3|0|0
She's All That|1999|comedy|Miramax|Robert Iscove|Freddie Prinze Jr.|105|40|5.9|0|0
American Pie|1999|comedy|Universal|Paul Weitz|Jason Biggs|180|61|7.0|0|0
Scary Movie|2000|comedy,horror|Dimension|Keenen Ivory Wayans|Anna Faris|260|52|6.2|0|0
Austin Powers: International Man of Mystery|1997|comedy|New Line|Jay Roach|Mike Myers|95|72|7.0|0|0
Austin Powers: The Spy Who Shagged Me|1999|comedy|New Line|Jay Roach|Mike Myers|380|52|6.6|0|0
Wayne's World|1992|comedy|Paramount|Penelope Spheeris|Mike Myers|250|86|7.0|0|0
Tommy Boy|1995|comedy|Paramount|Peter Segal|Chris Farley|70|46|7.1|0|0
Office Space|1999|comedy|20th Century Fox|Mike Judge|Ron Livingston|20|80|7.6|0|0
Clerks|1994|comedy|Miramax|Kevin Smith|Brian O'Halloran|10|89|7.7|0|0
The Nutty Professor|1996|comedy,scifi|Universal|Tom Shadyac|Eddie Murphy|260|64|5.7|0|0
Shrek the Third|2007|comedy,family|DreamWorks|Chris Miller|Mike Myers|490|41|6.1|0|0
48 Hrs.|1982|action,comedy|Paramount|Walter Hill|Nick Nolte|210|93|6.9|0|0
Beverly Hills Cop II|1987|action,comedy|Paramount|Tony Scott|Eddie Murphy|400|46|6.5|0|0
Big Daddy|1999|comedy|Columbia|Dennis Dugan|Adam Sandler|300|40|6.4|0|0
50 First Dates|2004|comedy|Columbia|Peter Segal|Adam Sandler|200|45|6.8|0|0
The Wedding Singer|1998|comedy|New Line|Frank Coraci|Adam Sandler|140|68|6.8|0|0
Uncut Gems|2019|drama,horror|A24|Safdie Brothers|Adam Sandler|25|91|7.4|0|0
Grown Ups|2010|comedy|Columbia|Dennis Dugan|Adam Sandler|240|10|6.0|0|0
Click|2006|comedy,scifi|Columbia|Frank Coraci|Adam Sandler|210|33|6.4|0|0
Ace Ventura: When Nature Calls|1995|comedy|Warner Bros.|Steve Oedekerk|Jim Carrey|210|20|6.4|0|0
Eternal Sunshine of the Spotless Mind|2004|drama,scifi|Focus Features|Michel Gondry|Jim Carrey|55|92|8.3|1|0
Yes Man|2008|comedy|Warner Bros.|Peyton Reed|Jim Carrey|140|46|6.8|0|0
Me, Myself & Irene|2000|comedy|20th Century Fox|Farrelly Brothers|Jim Carrey|150|47|6.6|0|0
How the Grinch Stole Christmas|2000|comedy,family|Universal|Ron Howard|Jim Carrey|490|50|6.3|1|0
The Santa Clause|1994|comedy,family|Disney|John Pasquin|Tim Allen|300|72|6.5|0|0
Galaxy Quest|1999|comedy,scifi|DreamWorks|Dean Parisot|Tim Allen|130|90|7.4|0|0
Home Alone 2: Lost in New York|1992|comedy,family|20th Century Fox|Chris Columbus|Macaulay Culkin|340|35|6.8|0|0
National Lampoon's Christmas Vacation|1989|comedy|Warner Bros.|Jeremiah S. Chechik|Chevy Chase|160|71|7.5|0|0
A Christmas Story|1983|comedy,family|MGM|Bob Clark|Peter Billingsley|55|89|7.9|0|0
Love Actually|2003|comedy,drama|Universal|Richard Curtis|Hugh Grant|105|64|7.6|0|0
Four Weddings and a Funeral|1994|comedy|Gramercy|Mike Newell|Hugh Grant|120|96|7.1|0|0
Bridget Jones's Diary|2001|comedy|Miramax|Sharon Maguire|Renée Zellweger|125|80|6.8|0|0
My Big Fat Greek Wedding|2002|comedy|IFC|Joel Zwick|Nia Vardalos|380|76|6.6|0|0
The Proposal|2009|comedy|Disney|Anne Fletcher|Sandra Bullock|240|45|6.7|0|0
Miss Congeniality|2000|comedy|Warner Bros.|Donald Petrie|Sandra Bullock|180|42|6.3|0|0
The Heat|2013|action,comedy|20th Century Fox|Paul Feig|Sandra Bullock|200|66|6.6|0|0
While You Were Sleeping|1995|comedy,drama|Hollywood Pictures|Jon Turteltaub|Sandra Bullock|160|81|6.8|0|0
Runaway Bride|1999|comedy|Paramount|Garry Marshall|Julia Roberts|260|46|5.6|0|0
My Best Friend's Wedding|1997|comedy|TriStar|P. J. Hogan|Julia Roberts|240|73|6.4|0|0
Steel Magnolias|1989|comedy,drama|TriStar|Herbert Ross|Sally Field|180|65|7.3|0|0
Beaches|1988|drama|Touchstone|Garry Marshall|Bette Midler|120|35|6.9|0|0
The Notebook|2004|drama|New Line|Nick Cassavetes|Ryan Gosling|130|53|7.8|0|0
Drive|2011|action,drama|FilmDistrict|Nicolas Winding Refn|Ryan Gosling|50|93|7.8|0|0
The Fall Guy|2024|action,comedy|Universal|David Leitch|Ryan Gosling|95|81|6.8|0|0
Pride & Prejudice|2005|drama|Focus Features|Joe Wright|Keira Knightley|55|87|7.8|0|0
Atonement|2007|drama|Focus Features|Joe Wright|Keira Knightley|80|83|7.8|1|0
Sense and Sensibility|1995|drama|Columbia|Ang Lee|Emma Thompson|90|97|7.7|1|0
Brokeback Mountain|2005|drama|Focus Features|Ang Lee|Heath Ledger|130|87|7.7|3|0
Life of Pi|2012|drama,scifi|20th Century Fox|Ang Lee|Suraj Sharma|155|86|7.9|4|0
Hugo|2011|drama,family|Paramount|Martin Scorsese|Asa Butterfield|90|93|7.5|5|0
Mystic River|2003|drama,horror|Warner Bros.|Clint Eastwood|Sean Penn|125|88|7.9|2|0
Milk|2008|drama|Focus Features|Gus Van Sant|Sean Penn|45|93|7.5|2|0
Dallas Buyers Club|2013|drama|Focus Features|Jean-Marc Vallée|Matthew McConaughey|35|92|8.0|3|0
Mud|2012|drama|Roadside|Jeff Nichols|Matthew McConaughey|28|97|7.4|0|0
A Time to Kill|1996|drama|Warner Bros.|Joel Schumacher|Matthew McConaughey|210|67|7.5|0|0
How to Lose a Guy in 10 Days|2003|comedy|Paramount|Donald Petrie|Kate Hudson|160|43|6.4|0|0
Almost Famous|2000|comedy,drama|DreamWorks|Cameron Crowe|Patrick Fugit|50|89|7.9|1|0
Say Anything...|1989|comedy,drama|20th Century Fox|Cameron Crowe|John Cusack|45|98|7.3|0|0
High Fidelity|2000|comedy|Touchstone|Stephen Frears|John Cusack|50|91|7.4|0|0
Being John Malkovich|1999|comedy,scifi|USA Films|Spike Jonze|John Cusack|45|94|7.7|0|0
Her|2013|drama,scifi|Warner Bros.|Spike Jonze|Joaquin Phoenix|35|95|8.0|1|0
The Village|2004|horror|Touchstone|M. Night Shyamalan|Bryce Dallas Howard|170|43|6.6|0|0
Glass|2019|horror,scifi|Universal|M. Night Shyamalan|James McAvoy|125|37|6.6|0|0
Old|2021|horror|Universal|M. Night Shyamalan|Gael García Bernal|55|50|5.8|0|0
Annabelle|2014|horror|Warner Bros.|John R. Leonetti|Annabelle Wallis|110|29|5.4|0|0
The Conjuring 2|2016|horror|Warner Bros.|James Wan|Vera Farmiga|130|80|7.3|0|0
The Nun|2018|horror|Warner Bros.|Corin Hardy|Taissa Farmiga|140|24|5.3|0|0
It Chapter Two|2019|horror|Warner Bros.|Andy Muschietti|James McAvoy|240|62|6.5|0|0
Halloween (2018)|2018|horror|Universal|David Gordon Green|Jamie Lee Curtis|200|79|6.5|0|0
Scream 2|1997|horror|Dimension|Wes Craven|Neve Campbell|190|83|6.3|0|0
I Know What You Did Last Summer|1997|horror|Columbia|Jim Gillespie|Jennifer Love Hewitt|140|39|5.7|0|0
The Grudge|2004|horror|Columbia|Takashi Shimizu|Sarah Michelle Gellar|170|39|5.9|0|0
28 Days Later|2002|horror,scifi|Fox Searchlight|Danny Boyle|Cillian Murphy|80|87|7.5|0|0
Cloverfield|2008|horror,scifi|Paramount|Matt Reeves|Michael Stahl-David|125|78|7.0|0|0
10 Cloverfield Lane|2016|horror,scifi|Paramount|Dan Trachtenberg|Mary Elizabeth Winstead|85|90|7.2|0|0
The Babadook|2014|horror|IFC|Jennifer Kent|Essie Davis|1|98|6.8|0|0
The Witch|2016|horror|A24|Robert Eggers|Anya Taylor-Joy|30|91|6.9|0|0
Midsommar|2019|horror|A24|Ari Aster|Florence Pugh|30|83|7.1|0|0
It Follows|2015|horror|RADiUS-TWC|David Robert Mitchell|Maika Monroe|20|95|6.8|0|0
Don't Breathe|2016|horror|Screen Gems|Fede Álvarez|Jane Levy|110|88|7.1|0|0
The Purge|2013|horror,scifi|Universal|James DeMonaco|Ethan Hawke|85|38|5.7|0|0
Sinister|2012|horror|Lionsgate|Scott Derrickson|Ethan Hawke|60|63|6.8|0|0
The Black Phone|2022|horror|Universal|Scott Derrickson|Mason Thames|95|83|6.9|0|0
M3GAN|2022|horror,scifi|Universal|Gerard Johnstone|Allison Williams|100|93|6.3|0|0
Longlegs|2024|horror|Neon|Osgood Perkins|Maika Monroe|75|86|6.7|0|0
Five Nights at Freddy's|2023|horror|Universal|Emma Tammi|Josh Hutcherson|140|30|5.4|0|0
Jaws 2|1978|horror,action|Universal|Jeannot Szwarc|Roy Scheider|300|60|5.8|0|0
Pet Sematary|1989|horror|Paramount|Mary Lambert|Dale Midkiff|130|55|6.6|0|0
The Fly|1986|horror,scifi|20th Century Fox|David Cronenberg|Jeff Goldblum|100|93|7.6|1|0
An American Werewolf in London|1981|horror,comedy|Universal|John Landis|David Naughton|85|89|7.5|1|0
Dawn of the Dead|1978|horror|United Film|George A. Romero|David Emge|25|93|7.8|0|0
Prey|2022|action,horror,scifi|20th Century Studios|Dan Trachtenberg|Amber Midthunder|1|94|7.1|0|0
Alien: Romulus|2024|horror,scifi|20th Century Studios|Fede Álvarez|Cailee Spaeny|110|80|7.1|0|0
Prometheus|2012|horror,scifi|20th Century Fox|Ridley Scott|Noomi Rapace|160|73|7.0|0|0
Alien 3|1992|horror,scifi|20th Century Fox|David Fincher|Sigourney Weaver|110|47|6.4|0|0
Planet of the Apes|1968|scifi|20th Century Fox|Franklin J. Schaffner|Charlton Heston|230|86|8.0|0|0
Rise of the Planet of the Apes|2011|action,scifi|20th Century Fox|Rupert Wyatt|James Franco|230|82|7.6|0|0
Dawn of the Planet of the Apes|2014|action,scifi|20th Century Fox|Matt Reeves|Andy Serkis|270|91|7.6|0|0
War for the Planet of the Apes|2017|action,scifi|20th Century Fox|Matt Reeves|Andy Serkis|180|94|7.4|0|0
Star Trek|2009|action,scifi|Paramount|J. J. Abrams|Chris Pine|330|94|7.9|1|0
Star Trek II: The Wrath of Khan|1982|action,scifi|Paramount|Nicholas Meyer|William Shatner|240|88|7.7|0|0
Star Trek Into Darkness|2013|action,scifi|Paramount|J. J. Abrams|Chris Pine|290|84|7.7|0|0
Super 8|2011|scifi,family|Paramount|J. J. Abrams|Joel Courtney|170|82|7.0|0|0
The Day After Tomorrow|2004|action,scifi|20th Century Fox|Roland Emmerich|Dennis Quaid|270|45|6.5|0|0
2012|2009|action,scifi|Columbia|Roland Emmerich|John Cusack|230|39|5.8|0|0
Deep Impact|1998|drama,scifi|Paramount|Mimi Leder|Téa Leoni|250|45|6.2|0|0
Twister|1996|action,scifi|Warner Bros.|Jan de Bont|Helen Hunt|470|64|6.5|0|0
Pacific Rim|2013|action,scifi|Warner Bros.|Guillermo del Toro|Charlie Hunnam|135|72|6.9|0|0
Pan's Labyrinth|2006|drama,scifi|Picturehouse|Guillermo del Toro|Ivana Baquero|55|95|8.2|3|0
Hellboy|2004|action,scifi|Columbia|Guillermo del Toro|Ron Perlman|95|81|6.8|0|0
Godzilla|2014|action,scifi|Warner Bros.|Gareth Edwards|Aaron Taylor-Johnson|280|76|6.4|0|0
Godzilla vs. Kong|2021|action,scifi|Warner Bros.|Adam Wingard|Alexander Skarsgård|115|76|6.3|0|0
Kong: Skull Island|2017|action,scifi|Warner Bros.|Jordan Vogt-Roberts|Tom Hiddleston|210|76|6.6|0|0
King Kong|2005|action,scifi|Universal|Peter Jackson|Naomi Watts|330|84|7.2|3|0
The Lord of the Rings: The Two Towers|2002|action,scifi|New Line|Peter Jackson|Elijah Wood|540|95|8.8|2|0
The Hobbit: An Unexpected Journey|2012|action,scifi|Warner Bros.|Peter Jackson|Martin Freeman|380|64|7.8|0|0
Harry Potter and the Prisoner of Azkaban|2004|scifi,family|Warner Bros.|Alfonso Cuarón|Daniel Radcliffe|380|90|7.9|0|0
Harry Potter and the Goblet of Fire|2005|scifi,family|Warner Bros.|Mike Newell|Daniel Radcliffe|420|88|7.7|0|0
Harry Potter and the Chamber of Secrets|2002|scifi,family|Warner Bros.|Chris Columbus|Daniel Radcliffe|460|82|7.4|0|0
Harry Potter and the Half-Blood Prince|2009|scifi,family|Warner Bros.|David Yates|Daniel Radcliffe|400|84|7.6|0|0
Fantastic Beasts and Where to Find Them|2016|scifi,family|Warner Bros.|David Yates|Eddie Redmayne|290|74|7.2|1|0
The Chronicles of Narnia: The Lion, the Witch and the Wardrobe|2005|scifi,family|Disney|Andrew Adamson|Georgie Henley|460|76|6.9|1|0
Children of Men|2006|action,scifi|Universal|Alfonso Cuarón|Clive Owen|50|92|7.9|0|0
Roma|2018|drama|Netflix|Alfonso Cuarón|Yalitza Aparicio|1|96|7.7|3|0
Gattaca|1997|drama,scifi|Columbia|Andrew Niccol|Ethan Hawke|25|83|7.8|0|0
Ex Machina|2015|drama,scifi|A24|Alex Garland|Domhnall Gleeson|35|92|7.7|1|0
Annihilation|2018|horror,scifi|Paramount|Alex Garland|Natalie Portman|40|88|6.8|0|0
Moon|2009|drama,scifi|Sony Classics|Duncan Jones|Sam Rockwell|7|90|7.8|0|0
Source Code|2011|action,scifi|Summit|Duncan Jones|Jake Gyllenhaal|75|92|7.5|0|0
Donnie Darko|2001|drama,scifi|Newmarket|Richard Kelly|Jake Gyllenhaal|2|87|8.0|0|0
Enemy|2013|drama,horror|A24|Denis Villeneuve|Jake Gyllenhaal|2|71|6.9|0|0
Southpaw|2015|drama|Weinstein|Antoine Fuqua|Jake Gyllenhaal|65|61|7.3|0|0
I, Robot|2004|action,scifi|20th Century Fox|Alex Proyas|Will Smith|230|56|7.1|0|0
Tron: Legacy|2010|action,scifi|Disney|Joseph Kosinski|Garrett Hedlund|210|51|6.8|0|0
Real Steel|2011|action,scifi,family|Disney|Shawn Levy|Hugh Jackman|125|60|7.1|0|0
Into the Woods|2014|family,scifi|Disney|Rob Marshall|Meryl Streep|160|71|5.9|0|0
Hairspray|2007|comedy,family|New Line|Adam Shankman|Nikki Blonsky|160|91|6.7|0|0
Footloose|1984|drama|Paramount|Herbert Ross|Kevin Bacon|200|70|6.6|0|0
Flashdance|1983|drama|Paramount|Adrian Lyne|Jennifer Beals|260|34|6.2|1|0
An Officer and a Gentleman|1982|drama|Paramount|Taylor Hackford|Richard Gere|340|78|7.0|2|0
Pretty in Pink|1986|comedy,drama|Paramount|Howard Deutch|Molly Ringwald|85|74|6.8|0|0
Risky Business|1983|comedy|Warner Bros.|Paul Brickman|Tom Cruise|180|96|6.8|0|0
Cocktail|1988|drama|Touchstone|Roger Donaldson|Tom Cruise|180|5|5.9|0|0
Days of Thunder|1990|action,drama|Paramount|Tony Scott|Tom Cruise|180|38|6.0|0|0
Born on the Fourth of July|1989|drama|Universal|Oliver Stone|Tom Cruise|150|86|7.2|2|0
Wall Street|1987|drama|20th Century Fox|Oliver Stone|Michael Douglas|100|79|7.3|1|0
Basic Instinct|1992|horror|TriStar|Paul Verhoeven|Michael Douglas|240|55|7.0|0|0
Romancing the Stone|1984|action,comedy|20th Century Fox|Robert Zemeckis|Michael Douglas|200|85|6.9|0|0
Falling Down|1993|drama|Warner Bros.|Joel Schumacher|Michael Douglas|90|74|7.6|0|0
Traffic|2000|drama|USA Films|Steven Soderbergh|Michael Douglas|200|92|7.5|4|0
Good Morning, Vietnam|1987|comedy,drama|Touchstone|Barry Levinson|Robin Williams|300|89|7.3|0|0
Dead Poets Society|1989|drama|Touchstone|Peter Weir|Robin Williams|200|85|8.1|1|0
Patch Adams|1998|comedy,drama|Universal|Tom Shadyac|Robin Williams|240|23|6.8|0|0
The Birdcage|1996|comedy|United Artists|Mike Nichols|Robin Williams|230|80|7.1|0|0
Awakenings|1990|drama|Columbia|Penny Marshall|Robert De Niro|110|86|7.8|0|0
Sully|2016|drama|Warner Bros.|Clint Eastwood|Tom Hanks|150|85|7.4|0|0
Captain Phillips|2013|action,drama|Columbia|Paul Greengrass|Tom Hanks|130|93|7.8|0|0
Saving Mr. Banks|2013|drama,family|Disney|John Lee Hancock|Emma Thompson|100|79|7.5|0|0
The Terminal|2004|comedy,drama|DreamWorks|Steven Spielberg|Tom Hanks|125|61|7.4|0|0
Road to Perdition|2002|drama|DreamWorks|Sam Mendes|Tom Hanks|160|81|7.7|1|0
The Da Vinci Code|2006|drama,horror|Columbia|Ron Howard|Tom Hanks|340|25|6.6|0|0
Bridge of Spies|2015|drama|DreamWorks|Steven Spielberg|Tom Hanks|95|91|7.6|1|0
The Post|2017|drama|20th Century Fox|Steven Spielberg|Meryl Streep|100|88|7.2|0|0
Lincoln|2012|drama|DreamWorks|Steven Spielberg|Daniel Day-Lewis|240|90|7.3|2|0
There Will Be Blood|2007|drama|Paramount Vantage|Paul Thomas Anderson|Daniel Day-Lewis|60|91|8.2|2|0
Boogie Nights|1997|drama|New Line|Paul Thomas Anderson|Mark Wahlberg|50|94|7.9|0|0
Magnolia|1999|drama|New Line|Paul Thomas Anderson|Tom Cruise|45|82|8.0|0|0
Licorice Pizza|2021|comedy,drama|United Artists|Paul Thomas Anderson|Alana Haim|20|90|7.1|0|0
The Master|2012|drama|The Weinstein Company|Paul Thomas Anderson|Joaquin Phoenix|22|85|7.1|0|0
Jackie Brown|1997|drama,horror|Miramax|Quentin Tarantino|Pam Grier|80|88|7.5|0|0
The Hateful Eight|2015|drama,horror|The Weinstein Company|Quentin Tarantino|Samuel L. Jackson|65|75|7.8|1|0
Snatch|2000|comedy,action|Columbia|Guy Ritchie|Jason Statham|50|74|8.2|0|0
The Gentlemen|2019|action,comedy|STXfilms|Guy Ritchie|Matthew McConaughey|40|75|7.8|0|0
Lock, Stock and Two Smoking Barrels|1998|comedy,action|Gramercy|Guy Ritchie|Jason Flemyng|7|76|8.1|0|0
The Transporter|2002|action|20th Century Fox|Louis Leterrier|Jason Statham|45|54|6.8|0|0
The Meg|2018|action,horror,scifi|Warner Bros.|Jon Turteltaub|Jason Statham|170|46|5.6|0|0
Fast Five|2011|action|Universal|Justin Lin|Vin Diesel|270|78|7.3|0|0
Fast & Furious 6|2013|action|Universal|Justin Lin|Vin Diesel|300|71|7.0|0|0
The Fate of the Furious|2017|action|Universal|F. Gary Gray|Vin Diesel|270|67|6.6|0|0
2 Fast 2 Furious|2003|action|Universal|John Singleton|Paul Walker|200|36|5.9|0|0
xXx|2002|action|Columbia|Rob Cohen|Vin Diesel|230|48|5.9|0|0
Moana 2|2024|family,comedy|Disney|David Derrick Jr.|Auliʻi Cravalho|460|62|6.8|0|0
The Rundown|2003|action,comedy|Universal|Peter Berg|Dwayne Johnson|80|69|6.7|0|0
San Andreas|2015|action|Warner Bros.|Brad Peyton|Dwayne Johnson|190|50|6.1|0|0
Central Intelligence|2016|action,comedy|Warner Bros.|Rawson Marshall Thurber|Dwayne Johnson|155|71|6.3|0|0
Jungle Cruise|2021|action,family|Disney|Jaume Collet-Serra|Dwayne Johnson|130|62|6.6|0|0
The Scorpion King|2002|action,scifi|Universal|Chuck Russell|Dwayne Johnson|150|41|5.6|0|0
The Mummy Returns|2001|action,scifi|Universal|Stephen Sommers|Brendan Fraser|330|47|6.4|0|0
George of the Jungle|1997|comedy,family|Disney|Sam Weisman|Brendan Fraser|180|55|5.5|0|0
The Whale|2022|drama|A24|Darren Aronofsky|Brendan Fraser|20|65|7.7|2|0
Requiem for a Dream|2000|drama|Artisan|Darren Aronofsky|Ellen Burstyn|7|79|8.3|0|0
The Wrestler|2008|drama|Fox Searchlight|Darren Aronofsky|Mickey Rourke|40|98|7.9|0|0
The Iron Giant|1999|family,scifi|Warner Bros.|Brad Bird|Jennifer Aniston|50|96|8.1|0|0
Monsters University|2013|family,comedy|Pixar|Dan Scanlon|Billy Crystal|360|80|7.2|0|0
Brave|2012|family,scifi|Pixar|Mark Andrews|Kelly Macdonald|300|79|7.1|1|0
A Bug's Life|1998|family,comedy|Pixar|John Lasseter|Dave Foley|300|92|7.2|0|0
Cars 2|2011|family,comedy|Pixar|John Lasseter|Owen Wilson|260|40|6.2|0|0
Luca|2021|family,comedy|Pixar|Enrico Casarosa|Jacob Tremblay|1|91|7.4|0|0
Elemental|2023|family|Pixar|Peter Sohn|Leah Lewis|160|76|7.0|0|0
Turning Red|2022|family,comedy|Pixar|Domee Shi|Rosalie Chiang|1|95|7.0|0|0
Onward|2020|family,scifi|Pixar|Dan Scanlon|Tom Holland|65|88|7.4|0|0
The Good Dinosaur|2015|family|Pixar|Peter Sohn|Raymond Ochoa|160|76|6.7|0|0
Pocahontas|1995|family|Disney|Mike Gabriel|Irene Bedard|260|55|6.7|2|0
The Hunchback of Notre Dame|1996|family,drama|Disney|Gary Trousdale|Tom Hulce|180|94|7.0|0|0
Hercules|1997|family,comedy|Disney|Ron Clements|Tate Donovan|180|84|7.3|0|0
Lilo & Stitch|2002|family,comedy|Disney|Chris Sanders|Daveigh Chase|240|87|7.3|0|0
The Princess and the Frog|2009|family|Disney|Ron Clements|Anika Noni Rose|150|85|7.2|0|0
Raya and the Last Dragon|2021|family,action|Disney|Don Hall|Kelly Marie Tran|60|94|7.3|0|0
Ralph Breaks the Internet|2018|family,comedy|Disney|Rich Moore|John C. Reilly|240|88|7.0|0|0
Bolt|2008|family,comedy|Disney|Chris Williams|John Travolta|160|89|6.8|0|0
The Emperor's New Groove|2000|family,comedy|Disney|Mark Dindal|David Spade|140|85|7.4|0|0
Peter Pan|1953|family|Disney|Clyde Geronimi|Bobby Driscoll|500|78|7.3|0|0
Sleeping Beauty|1959|family|Disney|Clyde Geronimi|Mary Costa|400|90|7.2|0|0
Dumbo|1941|family|Disney|Ben Sharpsteen|Edward Brophy|300|98|7.2|1|0
Fantasia|1940|family|Disney|Various|Leopold Stokowski|900|95|7.7|0|0
Kung Fu Panda 2|2011|family,action|DreamWorks|Jennifer Yuh Nelson|Jack Black|230|81|7.2|0|0
Kung Fu Panda 4|2024|family,action|DreamWorks|Mike Mitchell|Jack Black|200|71|6.3|0|0
How to Train Your Dragon 2|2014|family,action|DreamWorks|Dean DeBlois|Jay Baruchel|230|92|7.8|0|0
Puss in Boots: The Last Wish|2022|family,action|DreamWorks|Joel Crawford|Antonio Banderas|190|95|7.8|0|0
Megamind|2010|family,comedy|DreamWorks|Tom McGrath|Will Ferrell|200|73|7.2|0|0
The Prince of Egypt|1998|family,drama|DreamWorks|Brenda Chapman|Val Kilmer|190|80|7.1|1|0
The Croods|2013|family,comedy|DreamWorks|Chris Sanders|Nicolas Cage|230|72|7.1|0|0
Trolls|2016|family,comedy|DreamWorks|Mike Mitchell|Anna Kendrick|190|75|6.4|0|0
Sing|2016|family,comedy|Universal|Garth Jennings|Matthew McConaughey|360|72|7.1|0|0
Despicable Me 3|2017|family,comedy|Universal|Pierre Coffin|Steve Carell|310|59|6.2|0|0
Despicable Me 4|2024|family,comedy|Universal|Chris Renaud|Steve Carell|360|56|6.2|0|0
Minions: The Rise of Gru|2022|family,comedy|Universal|Kyle Balda|Steve Carell|400|70|6.5|0|0
The Grinch|2018|family,comedy|Universal|Scott Mosier|Benedict Cumberbatch|340|59|6.3|0|0
Coraline|2009|family,scifi|Focus Features|Henry Selick|Dakota Fanning|110|90|7.7|0|0
The Nightmare Before Christmas|1993|family,scifi|Touchstone|Henry Selick|Chris Sarandon|120|95|7.9|0|0
Corpse Bride|2005|family,scifi|Warner Bros.|Tim Burton|Johnny Depp|75|84|7.3|0|0
Fantastic Mr. Fox|2009|family,comedy|20th Century Fox|Wes Anderson|George Clooney|30|93|7.9|0|0
Rango|2011|family,comedy|Paramount|Gore Verbinski|Johnny Depp|170|88|7.2|1|0
Happy Feet|2006|family|Warner Bros.|George Miller|Elijah Wood|290|76|6.5|1|0
Shrek Forever After|2010|family,comedy|DreamWorks|Mike Mitchell|Mike Myers|300|58|6.3|0|0
Stuart Little|1999|family,comedy|Columbia|Rob Minkoff|Michael J. Fox|240|68|5.9|0|0
Matilda|1996|family,comedy|TriStar|Danny DeVito|Mara Wilson|65|90|7.0|0|0
The Parent Trap|1998|family,comedy|Disney|Nancy Meyers|Lindsay Lohan|130|86|6.6|0|0
Freaky Friday|2003|family,comedy|Disney|Mark Waters|Jamie Lee Curtis|190|88|6.3|0|0
Enchanted|2007|family,comedy|Disney|Kevin Lima|Amy Adams|190|93|7.1|0|0
School of Rock|2003|comedy,family|Paramount|Richard Linklater|Jack Black|140|91|7.2|0|0
Dazed and Confused|1993|comedy|Gramercy|Richard Linklater|Jason London|17|93|7.6|0|0
Boyhood|2014|drama|IFC|Richard Linklater|Ellar Coltrane|30|97|7.9|1|0
Before Sunrise|1995|drama|Columbia|Richard Linklater|Ethan Hawke|11|100|8.1|0|0
Mamma Mia! Here We Go Again|2018|comedy,family|Universal|Ol Parker|Lily James|130|80|6.6|0|0
Pitch Perfect|2012|comedy|Universal|Jason Moore|Anna Kendrick|90|81|7.1|0|0
The Princess Diaries|2001|comedy,family|Disney|Garry Marshall|Anne Hathaway|180|48|6.4|0|0
13 Going on 30|2004|comedy,scifi|Columbia|Gary Winick|Jennifer Garner|100|65|6.3|0|0
Heathers|1989|comedy,horror|New World|Michael Lehmann|Winona Ryder|3|93|7.2|0|0
Girl, Interrupted|1999|drama|Columbia|James Mangold|Winona Ryder|50|54|7.3|1|0
Gone in 60 Seconds|2000|action|Touchstone|Dominic Sena|Nicolas Cage|170|25|6.5|0|0
National Treasure: Book of Secrets|2007|action|Disney|Jon Turteltaub|Nicolas Cage|330|36|6.5|0|0
Leaving Las Vegas|1995|drama|MGM|Mike Figgis|Nicolas Cage|60|91|7.5|1|0
Raising Arizona|1987|comedy|20th Century Fox|Coen Brothers|Nicolas Cage|55|90|7.3|0|0
Moonstruck|1987|comedy,drama|MGM|Norman Jewison|Cher|200|93|7.1|3|0
Pig|2021|drama|Neon|Michael Sarnoski|Nicolas Cage|4|97|6.9|0|0
Big Fish|2003|drama,scifi|Columbia|Tim Burton|Ewan McGregor|110|75|8.0|0|0
Trainspotting|1996|drama,comedy|Miramax|Danny Boyle|Ewan McGregor|35|90|8.1|0|0
127 Hours|2010|drama|Fox Searchlight|Danny Boyle|James Franco|25|93|7.5|0|0
`;

/** Second leads for rows entered before the colead column existed. */
const COLEADS: Record<string, string> = {
  Titanic: "Kate Winslet",
  "Gone with the Wind": "Vivien Leigh",
  Casablanca: "Ingrid Bergman",
  "Forrest Gump": "Robin Wright",
  Speed: "Sandra Bullock",
  "Raiders of the Lost Ark": "Karen Allen",
  "Dune: Part Two": "Zendaya",
  Barbie: "Ryan Gosling",
  Gravity: "George Clooney",
  "The Hunger Games": "Josh Hutcherson",
  "The Hunger Games: Catching Fire": "Josh Hutcherson",
  Wicked: "Ariana Grande",
  "The Silence of the Lambs": "Anthony Hopkins",
  "Star Wars": "Carrie Fisher",
  "The Empire Strikes Back": "Carrie Fisher",
  "Return of the Jedi": "Carrie Fisher",
  "Mad Max: Fury Road": "Charlize Theron",
  "The Sound of Music": "Christopher Plummer",
  Rocky: "Talia Shire",
  Avatar: "Zoe Saldaña",
  "Jurassic World": "Bryce Dallas Howard",
  Bridesmaids: "Maya Rudolph",
  "The Godfather": "Al Pacino",
  "Good Will Hunting": "Robin Williams",
  Batman: "Jack Nicholson",
  "Pirates of the Caribbean: The Curse of the Black Pearl": "Keira Knightley",
  "Star Wars: The Force Awakens": "John Boyega",
};

/**
 * Women in the lists (directors and stars), for the Women directors / Leading women views.
 * Keep in sync when adding rows. Co-directing credits that include a woman count.
 */
export const WOMEN = new Set([
  // directors
  "Greta Gerwig", "Kathryn Bigelow", "Patty Jenkins", "Sofia Coppola", "Nora Ephron", "Penny Marshall", "Amy Heckerling",
  "Chloé Zhao", "Emerald Fennell", "Coralie Fargeat", "Celine Song", "Ava DuVernay", "Jane Campion", "Nancy Meyers",
  "Catherine Hardwicke", "Elizabeth Banks", "Phyllida Lloyd", "Chris Buck & Jennifer Lee", "Anna Boden & Ryan Fleck", "The Wachowskis",
  // stars
  "Kate Winslet", "Vivien Leigh", "Ingrid Bergman", "Robin Wright", "Sandra Bullock", "Karen Allen", "Zendaya", "Margot Robbie",
  "Jennifer Lawrence", "Cynthia Erivo", "Ariana Grande", "Jodie Foster", "Carrie Fisher", "Charlize Theron", "Talia Shire",
  "Zoe Saldaña", "Bryce Dallas Howard", "Maya Rudolph", "Keira Knightley", "Julie Andrews", "Judy Garland", "Kristen Bell",
  "Auliʻi Cravalho", "Ginnifer Goodwin", "Amy Poehler", "Adriana Caselotti", "Paige O'Hara", "Sigourney Weaver", "Uma Thurman",
  "Gal Gadot", "Marilyn Monroe", "Kristen Wiig", "Cameron Diaz", "Ellen Burstyn", "Emily Blunt", "Jamie Lee Curtis", "Neve Campbell",
  "Vera Farmiga", "Heather Donahue", "Katie Featherston", "Naomi Watts", "JoBeth Williams", "Daisy Ridley", "Lady Gaga",
  "Maia Kealoha", "Mélanie Laurent", "Anne Hathaway", "Lily Gladstone", "Kim Novak", "Grace Kelly", "Eva Marie Saint",
  "Tippi Hedren", "Rosamund Pike", "Frances McDormand", "Susan Sarandon", "Geena Davis", "Linda Hamilton", "Saoirse Ronan",
  "Florence Pugh", "Jessica Chastain", "Scarlett Johansson", "Meg Ryan", "Alicia Silverstone", "Carey Mulligan", "Demi Moore",
  "Margaret Qualley", "Greta Lee", "Holly Hunter", "Diane Keaton", "Helen Hunt", "Kristen Stewart", "Anna Kendrick",
  "Meryl Streep", "Amanda Seyfried", "Julia Roberts", "Audrey Hepburn", "Emma Stone", "Natalie Portman", "Toni Collette",
  "Michelle Yeoh", "Brie Larson", "Whoopi Goldberg", "Reese Witherspoon", "Lindsay Lohan", "Rachel McAdams",
]);

function slug(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const ALL_TIME_MOVIES: AllTimeMovie[] = ROWS.trim()
  .split("\n")
  .map((line) => {
    const [title, year, genres, studio, director, lead, adj, rt, imdb, wins, bp, colead] = line.split("|");
    return {
      id: slug(`${title}-${year}`),
      title,
      year: Number(year),
      genres: genres.split(",") as GoatGenre[],
      studio,
      director,
      lead,
      colead: colead || COLEADS[title] || undefined,
      adj: Number(adj),
      rt: Number(rt),
      imdb: Number(imdb),
      wins: Number(wins),
      bp: bp === "1",
    };
  });
