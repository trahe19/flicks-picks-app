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
