"""Shared world vocabulary for Midnight Mall. Used by the data generator and by evaluation."""

RESIDENTS = ["fountaine", "chip", "static", "rolo", "dash", "pip", "bea", "noodle", "penny", "glitch"]

SHOPS = {
    "fountaine": "fountain",
    "chip": "pager kiosk",
    "static": "record store",
    "rolo": "lost and found",
    "dash": "courier dock",
    "pip": "sticker booth",
    "bea": "guest desk",
    "noodle": "toy store",
    "penny": "token exchange",
    "glitch": "arcade",
}

# event -> (valence, intensity, description phrases)
EVENTS = {
    "blackout": (-1, 2, ["the lights died", "the power cut out", "the whole mall went dark"]),
    "flyer": (-1, 1, ["a sketchy flyer showed up", "someone slid a weird flyer under the door", "a fake memo got passed around"]),
    "glitch": (-1, 2, ["the arcade glitch scrambled a report", "a report came out as garbage", "the gremlin chewed up the output"]),
    "sale": (1, 1, ["the midnight sale started", "the pager kiosk closed a big deal", "a huge order came in"]),
    "spill": (-1, 1, ["a smoothie spilled by the fountain", "someone dropped a slushie on the escalator", "the food court flooded with soda"]),
    "karaoke": (1, 2, ["karaoke night took over center court", "the record store blasted a duet", "everyone sang at the fountain"]),
    "newstock": (1, 1, ["new stock arrived at the toy store", "a box of holo stickers arrived", "fresh pagers came in"]),
    "audit": (0, 2, ["penny ran a surprise audit", "the token count was off", "the ledger did not add up"]),
}

# latent temperament: (excitability, kindness, chaos)
TEMPERAMENT = {
    "fountaine": (0.1, 0.9, 0.0),
    "chip": (0.9, 0.7, 0.3),
    "static": (0.6, 0.2, 0.6),
    "rolo": (0.4, 0.6, 0.1),
    "dash": (0.2, 0.5, 0.1),
    "pip": (0.7, 0.8, 0.4),
    "bea": (0.5, 0.9, 0.1),
    "noodle": (0.8, 0.6, 0.5),
    "penny": (0.2, 0.3, 0.0),
    "glitch": (0.9, 0.1, 1.0),
}

REACTIONS = ["calm", "gasp", "laugh", "panic", "shrug"]
BOND_LABELS = ["up", "down", "same"]

# persona speech style
OPENERS = {
    "fountaine": ["calmly ,", "i hear that", "between us ,", "let us be fair ,"],
    "chip": ["omg !", "totally ,", "big news !", "okay so ,"],
    "static": ["psst ,", "not to be dramatic but", "word at the record store is", "spicy take :"],
    "rolo": ["a contact of mine says", "i know a guy who says", "per my rolodex ,", "fun fact ,"],
    "dash": ["fyi ,", "quick one :", "heads up ,", "noted :"],
    "pip": ["dreamy news :", "so like ,", "vibes check :", "i saw a sign that"],
    "bea": ["hi friends !", "gentle update :", "just so everyone knows ,", "sweet news :"],
    "noodle": ["beep ! i heard", "noodle says", "boop , rumor is", "tiny brain fact :"],
    "penny": ["for the record ,", "audit note :", "ledger says", "officially ,"],
    "glitch": ["hehe ,", "kzzt !", "chaos report :", "oops ,"],
}

CLOSERS = {
    "positive": ["love that for them", "honestly iconic", "the mall is thriving", "big win tonight"],
    "negative": ["not great", "yikes", "total mess", "somebody fix it"],
    "neutral": ["make of that what you will", "anyway", "just saying", "carry on"],
}

INTENSIFIERS = ["totally", "literally", "maybe", "apparently", "secretly", "loudly"]
NUMBERS = ["2", "3", "5", "7", "10", "12", "20", "99"]
OBJECTS = ["pagers", "stickers", "tokens", "slushies", "records", "flyers", "tickets", "reports"]
